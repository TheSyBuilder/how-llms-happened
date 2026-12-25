import '../../i18n/preact';
import '../../styles/games/chain-of-thought.css';
import {useEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {reducedMotion,usePlayed} from './played';
import Guess from './Guess';
import {COLUMNS,MIDDLE,RUNS,SLIP,answer,apply,chainStars,groups,guessPoints,histogram,label,large,problems,run,scores,small,splitFault,splitPoints,type Problem,type Score} from './chain-sim';

const DOTS=5,ROW=5.6,COL=30,FLOOR=122;
// One dot per attempt, stacked by how far the answer landed from the right one.
function Histogram({values,right,name}:{values:number[];right:number;name:string}){
 const counts=histogram(values,right),good=counts[MIDDLE]!;
 return <svg class="cot-hist" viewBox={`0 0 ${COLUMNS*COL} 146`} role="img" aria-label={`${name}: ${good} of ${values.length} attempts gave exactly ${right}.`}>
  <rect x={MIDDLE*COL} y="0" width={COL} height={FLOOR} class="cot-right-band"/>
  <path d={`M0 ${FLOOR}H${COLUMNS*COL}`} class="cot-axis"/>
  {counts.map((n,c)=><g class={c===MIDDLE?'is-right':''}>{Array.from({length:n},(_,i)=><circle cx={c*COL+4+(i%DOTS)*5.5} cy={FLOOR-4-Math.floor(i/DOTS)*ROW} r="2.3"/>)}</g>)}
  <text x="2" y="140">Too low</text><text x={COLUMNS*COL/2} y="140" text-anchor="middle" class="cot-answer">{`${right} ✓`}</text><text x={COLUMNS*COL-2} y="140" text-anchor="end">Too high</text>
 </svg>;
}

// The rule as a picture: what sharing a line does to every operation on it.
function SlipRule({most}:{most:number}){
 return <figure class="cot-rule"><figcaption>The solver holds one number. The more operations it does on one line, the more often each of them slips.</figcaption>
  <ol dir="ltr">{SLIP.slice(1,most+1).map((slip,i)=><li><span class="cot-rule-bar" style={`--h:${slip/50}`} aria-hidden="true"/><b>{`${slip}%`}</b><small>{i+1}</small></li>)}</ol>
  <p>Operations on the line</p></figure>;
}

const LINE_END=(m:number)=>`Each slips ${SLIP[m]}%`;
function Lane({problem,cuts,spent,done,onCut}:{problem:Problem;cuts:boolean[];spent:boolean;done:boolean;onCut?:(i:number)=>void}){
 const sizes=groups(problem.ops.length,cuts);let at=0,value=problem.start;
 return <ol class="cot-lines">{sizes.map((m,line)=>{
  const first=at,ops=problem.ops.slice(at,at+m);at+=m;
  const from=value;value=ops.reduce(apply,value);
  return <li key={first}>
   {onCut&&!done&&line>0&&<button type="button" class="cot-cut is-join" aria-pressed="true" data-cut={first-1} aria-label={`Line break before ${label(ops[0]!)}`} onClick={()=>onCut(first-1)}><span aria-hidden="true">↵</span></button>}
   <span class="cot-work" dir="ltr"><b class={`cot-held${line&&!done?' is-unknown':''}`}>{line&&!done?'?':from}</b>
    {ops.map((o,i)=><>{i>0&&(onCut&&!done?<button type="button" class="cot-cut" aria-pressed="false" data-cut={first+i-1} disabled={spent} aria-label={`Line break before ${label(o)}`} onClick={()=>onCut(first+i-1)}><span aria-hidden="true">↵</span></button>:null)}<b class="cot-op">{label(o)}</b></>)}
    <span class="cot-out">{`= ${done?value:'?'}`}</span></span>
   <small>{LINE_END(m)}</small>
  </li>;})}</ol>;
}

const X0=34,X1=352,Y0=218,Y1=26;
const sx=(size:number)=>X0+12+(Math.log10(size)-Math.log10(.3))/(Math.log10(700)-Math.log10(.3))*(X1-X0-18),sy=(rate:number)=>Y0-rate/60*(Y0-Y1);
function Mark({family,x,y,class:name}:{family:Score['family'];x:number;y:number;class:string}){
 return family==='PaLM'?<circle cx={x} cy={y} r="6.5" class={name}/>:family==='GPT'?<rect x={x-6} y={y-6} width="12" height="12" class={name}/>:<path d={`M${x} ${y-7.5}L${x+7.5} ${y+6}H${x-7.5}Z`} class={name}/>;
}
function ScaleChart({on,guesses}:{on:boolean;guesses?:[number,number]}){
 const families=['LaMDA','GPT','PaLM'] as const;
 return <figure class="cot-scale"><svg viewBox="0 0 360 256" role="img" aria-label={on?'Math problems solved with written steps. Every model under 10 billion parameters is at or below its score without steps. PaLM 540B rises from 17.9% to 56.9%.':'Math problems solved without written steps. Scores stay under 18% at every model size.'}>
   {[0,20,40,60].map(v=><g><path d={`M${X0} ${sy(v)}H${X1}`} class="cot-grid"/><text x={X0-6} y={sy(v)+4} text-anchor="end">{v}</text></g>)}
   {[[1,'1B'],[10,'10B'],[100,'100B']].map(([v,name])=><g><path d={`M${sx(v as number)} ${Y0}v5`} class="cot-axis"/><text x={sx(v as number)} y={Y0+19} text-anchor="middle">{name}</text></g>)}
   <text x={(X0+X1)/2} y="252" text-anchor="middle">Model size, in parameters</text>
   <text x={X0+4} y={Y1-4}>% of problems solved</text>
   {families.map(f=>{const points=scores.filter(s=>s.family===f);return <path d={'M'+points.map(s=>`${sx(s.size)} ${sy(on?s.on:s.off)}`).join('L')} class="cot-family"/>;})}
   {on&&scores.map(s=><path d={`M${sx(s.size)} ${sy(s.off)}V${sy(s.on)}`} class={`cot-stem${s.on<s.off?' is-worse':''}`}/>)}
   {on&&scores.map(s=><Mark family={s.family} x={sx(s.size)} y={sy(s.off)} class="cot-ghost"/>)}
   {scores.map(s=><Mark family={s.family} x={sx(s.size)} y={sy(on?s.on:s.off)} class={`cot-mark${on?s.on<s.off?' is-worse':' is-better':''}`}/>)}
   {guesses&&([[small,guesses[0]],[large,guesses[1]]] as const).map(([s,g])=><path d={`M${sx(s.size)-11} ${sy(Math.min(60,g))}h22`} class="cot-guess"/>)}
  </svg><figcaption>{families.map(f=><span><svg viewBox="0 0 18 18" aria-hidden="true"><Mark family={f} x={9} y={9} class="cot-mark"/></svg>{f}</span>)}<span><i class="cot-guess-key" aria-hidden="true"/>Your guess</span></figcaption></figure>;
}

type Outcome={now:number[];lines:number[];guess:number;right:number;nowRight:number;broken:boolean;fault:ReturnType<typeof splitFault>};
export default function ChainOfThought(){
 const touch=usePlayed('chain-of-thought');
 const [round,setRound]=useState(0);const [cuts,setCuts]=useState<boolean[]>([]);
 const [guess,setGuess]=useState(50);const [outcome,setOutcome]=useState<Outcome|null>(null);const [shown,setShown]=useState(RUNS);
 const [points,setPoints]=useState(0);const [history,setHistory]=useState<Outcome[]>([]);
 const [low,setLow]=useState(15);const [high,setHigh]=useState(30);const [flipped,setFlipped]=useState(false);const [on,setOn]=useState(false);
 const [result,setResult]=useState<GameResult|null>(null);
 const root=useRef<HTMLDivElement>(null),refocus=useRef<number|null>(null),verdict=useRef<HTMLDivElement>(null);
 const problem=problems[round],count=problem?.ops.length??0;
 const mine=Array.from({length:Math.max(0,count-1)},(_,i)=>cuts[i]??false),sizes=problem?groups(count,mine):[];
 usePart(root,round);
 // Cutting moves the button to a new line, so put the focus back on it.
 useEffect(()=>{if(refocus.current!==null){root.current?.querySelector<HTMLElement>(`[data-cut="${refocus.current}"]`)?.focus();refocus.current=null;}},[cuts]);
 useEffect(()=>{
  if(!outcome||shown>=RUNS)return undefined;
  const timer=setTimeout(()=>setShown(n=>Math.min(RUNS,n+5)),30);return ()=>clearTimeout(timer);
 },[outcome,shown]);
 useEffect(()=>{if(outcome||flipped)verdict.current?.scrollIntoView({block:'nearest',behavior:reducedMotion()?'auto':'smooth'});},[outcome,flipped]);
 const cut=(i:number)=>{touch();refocus.current=i;setCuts(mine.map((c,j)=>j===i?!c:c));};
 const go=()=>{
  if(!problem)return;touch();
  const right=answer(problem),now=run(problem,[count]),lines=run(problem,sizes),good=(v:number[])=>v.filter(x=>x===right).length;
  const next={now,lines,guess,right:good(lines),nowRight:good(now),broken:sizes.length>1,fault:splitFault(problem,sizes)};
  setOutcome(next);setShown(reducedMotion()?RUNS:0);
  // With no line break both lanes do the same work. The run does not count, and the player goes back to try a break.
  if(!next.broken)return;
  setHistory(h=>[...h,next]);
  setPoints(p=>p+guessPoints(guess,next.right)+(round===1?splitPoints(problem,sizes):0));
 };
 const next=()=>{setRound(round+1);setCuts([]);setGuess(50);setOutcome(null);};
 const back=()=>{refocus.current=0;setCuts([...mine]);setOutcome(null);};
 const flip=()=>{touch();setFlipped(true);setOn(true);setPoints(p=>p+guessPoints(low,small.on)+guessPoints(high,large.on));};
 const finish=()=>{
  const last=history.at(-1)!;
  setResult({slug:'chain-of-thought',stars:chainStars(points),score:{value:points,max:100,label:'Points'},
   headline:`My solver got ${last.nowRight} of 100 right at once, and ${last.right} when it wrote lines.`,
   detail:`${last.fault?'A more even split of the longer problem would do better on average.':'You found the best way to split the longer problem.'} In the 2022 paper, examples with written steps in the prompt took PaLM 540B from 17.9% to 56.9% on school math problems, with no retraining. Every model under 10 billion parameters got worse.`,
   shareText:`A toy solver got ${last.nowRight} of 100 right answering at once and ${last.right} when I let it write lines. The real result in the 2022 paper: 17.9% to 56.9%, and only for big models.`});
 };
 const replay=()=>{setRound(0);setCuts([]);setGuess(50);setOutcome(null);setHistory([]);setPoints(0);setLow(15);setHigh(30);setFlipped(false);setOn(false);setResult(null);};
 const left=problem?problem.lines-sizes.length:0,finished=!!outcome&&shown>=RUNS;
 const goal=problem?'Break the work into lines, then predict how often the solver gets it right.':'Real models now. Predict what written steps do to a small one and a large one.';
 return <div class="later-game cot-game" ref={root}>
  <GoalBar goal={goal} status={result?'Done':`Round ${round+1} / 3`} score={{value:points,max:100,label:'Points'}}/>
  {result?<ResultCard result={result} onReplay={replay}/>:problem?<>
   <p class="cot-question">{problem.question}</p>
   <div class="cot-lanes">
    <section class="cot-lane"><h3>Answer now</h3><Lane problem={problem} cuts={mine.map(()=>false)} spent done={!!outcome}/>
     {outcome&&<Histogram values={outcome.now.slice(0,shown)} right={answer(problem)} name="Answer now"/>}</section>
    <section class="cot-lane is-mine"><h3>Your lines <span>{left===0?'No lines left':left===1?'1 line left':`${left} lines left`}</span></h3><Lane problem={problem} cuts={mine} spent={left===0} done={!!outcome} onCut={cut}/>
     {outcome&&<Histogram values={outcome.lines.slice(0,shown)} right={answer(problem)} name="Your lines"/>}</section>
   </div>
   {outcome?<div class="cot-verdict" ref={verdict} aria-live="polite">{finished&&(!outcome.broken?<>
     <p><strong>You did not break a line, so both lanes did the same work.</strong> {`They got ${outcome.nowRight} and ${outcome.right} right, and any difference is luck. This run does not count.`}</p>
     <button type="button" class="game-btn is-primary" onClick={back}>Go back and break a line</button></>:<>
     <p><strong>{`${outcome.nowRight} right at once. ${outcome.right} right with your lines.`}</strong> {`You said ${outcome.guess}.`} {round===0?'Same solver, same operations. Only the space to work changed.':!outcome.fault?'You spread the crowding out, which is the best split of four lines.':<>{outcome.fault.unused>0?`You left ${outcome.fault.unused} of your ${problem.lines} lines unused.`:`You put ${outcome.fault.most} operations on one line, so each of them slipped ${SLIP[outcome.fault.most as 3]}% of the time.`} <span>The best split uses all four lines and puts no more than two operations on any of them.</span></>}</p>
     <button type="button" class="game-btn is-primary" onClick={next}>{round===0?'Longer problem, same 4 lines':'Try it on real models'}</button></>)}
    </div>:<div class="cot-setup"><SlipRule most={count}/><div class="cot-bet">
     <Guess id="cot-guess" label="Out of 100 tries, how many will your lines get right?" value={guess} unit="" onInput={v=>{touch();setGuess(v);}}/>
     <button type="button" class="game-btn is-primary" onClick={go}>Run both lanes 100 times</button></div></div>}
  </>:<>
   <p class="cot-question">Real models answered grade-school math problems. Then each saw examples with the working written out. What changed?</p>
   <div class="cot-real"><ScaleChart on={on} guesses={[low,high]}/>
    <div class="cot-bet">{flipped?<div class="cot-verdict" ref={verdict} aria-live="polite">
      <button type="button" class="game-btn cot-switch" role="switch" aria-checked={on} onClick={()=>setOn(!on)}>{on?'Written steps: on':'Written steps: off'}</button>
      <p><strong>PaLM 540B: 17.9% to 56.9%.</strong> {`You said ${high}%.`}</p><p><strong>PaLM 8B: 4.9% to 4.1%.</strong> {`You said ${low}%.`}</p>
      <p>All seven models under 10 billion parameters got worse. The authors read their steps and found them fluent but illogical.</p>
      <button type="button" class="game-btn is-primary" onClick={finish}>See my result</button></div>
     :<><p>These scores are without written steps.</p>
      <Guess id="cot-low" label="PaLM 8B scores 4.9%. With written steps?" value={low} max={60} onInput={v=>{touch();setLow(v);}}/>
      <Guess id="cot-high" label="PaLM 540B scores 17.9%. With written steps?" value={high} max={60} onInput={v=>{touch();setHigh(v);}}/>
      <button type="button" class="game-btn is-primary" onClick={flip}>Turn written steps on</button></>}</div></div>
  </>}
  <p class="toy-note">The solver’s slip rates are a rule we made up. The model scores in round 3 are from the paper’s Table 2.</p>
 </div>;
}
