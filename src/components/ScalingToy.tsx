import '../i18n/preact';
import '../styles/games/scaling-laws.css';
import {useLayoutEffect,useRef,useState} from 'preact/hooks';
import GoalBar from './game/GoalBar';
import ResultCard,{type GameResult} from './game/ResultCard';
import {usePart} from './game/usePart';
import {usePlayed} from './later/played';
import {HIGH,LOW,MAX_LENGTH,QUESTION,bets,curve,family,looksSudden,lossOf,missBy,place,rightCalls,rightOption,scalingStars,startGuess,type Bet,type Score} from './later/scaling-game';

const amount=(n:number)=>n>=1e12?`${n/1e12}T`:n>=1e9?`${n/1e9}B`:n>=1e6?`${n/1e6}M`:'0';
const off=(n:number)=>n<10?n.toFixed(1):String(Math.round(n));
const percent=(v:number)=>v>=.1?`${Math.round(v*100)}%`:v>=.01?`${(v*100).toFixed(0)}%`:v>=.001?`${(v*100).toFixed(1)}%`:'0%';
const W=480,H=216,X0=46,X1=462,Y0=12,Y1=164;
const words={size:{unit:'parameters',axis:'Parameters: the numbers a model learns',bet:'a model with 1 billion parameters'},text:{unit:'tokens',axis:'Tokens read: words or pieces of words',bet:'a model that reads 20 billion tokens'}};

// The ruler runs from the first trained model to the guess. It meets every dot only where the trend is straight.
function LossChart({bet,guess,logX,logY,shown}:{bet:Bet;guess:number;logX:boolean;logY:boolean;shown:boolean}){
 const from=logX?bet.known[0]!/2:0,to=bet.target*(logX?1.6:1.06);
 const x=(n:number)=>X0+place(n,from,to,logX)*(X1-X0),y=(l:number)=>Y1-place(l,LOW,HIGH,logY)*(Y1-Y0);
 const ticks=logX?[1e6,1e7,1e8,1e9,1e10].filter(n=>n>=from&&n<=to):[0,.25,.5,.75,1].map(f=>f*bet.target);
 const truth=lossOf(bet.law,bet.target),first=bet.known[0]!;
 const fit=Array.from({length:80},(_,i)=>logX?first*(bet.target/first)**(i/79):first+(bet.target-first)*(i/79)**3).map((n,i)=>`${i?'L':'M'}${x(n).toFixed(1)} ${y(lossOf(bet.law,n)).toFixed(1)}`).join('');
 return <svg class="sl-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Loss of ${bet.known.length} trained models against ${words[bet.id].unit}. Your guess for ${amount(bet.target)}: ${guess.toFixed(2)}.${shown?` Published fit: ${truth.toFixed(2)}.`:''}`}>
  {[1,2,3,4,5].map(l=><g><path class="sl-grid" d={`M${X0} ${y(l)}H${X1}`}/><text class="sl-tick" x={X0-10} y={y(l)+6} text-anchor="end">{l}</text></g>)}
  {ticks.map(n=><g><path class="sl-grid" d={`M${x(n)} ${Y0}V${Y1}`}/><text class="sl-tick" x={x(n)} y={Y1+22} text-anchor="middle">{amount(n)}</text></g>)}
  <path class="sl-axis" d={`M${X0} ${Y0}V${Y1}H${X1}`}/>
  <text class="sl-tick" x={X1} y={Y1+45} text-anchor="end">{words[bet.id].axis}</text>
  <text class="sl-tick" x={X0+8} y={Y1-10}>Loss: lower is better</text>
  {shown&&<path class="sl-fit" d={fit}/>}
  <path class="sl-ruler" d={`M${x(first)} ${y(lossOf(bet.law,first))}L${x(bet.target)} ${y(guess)}`}/>
  {bet.known.map(n=><circle class="sl-dot" cx={x(n)} cy={y(lossOf(bet.law,n))} r="7"/>)}
  {shown&&<rect class="sl-truth" x={x(bet.target)-8} y={y(truth)-8} width="16" height="16"/>}
  <circle class="sl-guess" cx={x(bet.target)} cy={y(guess)} r="9"/>
  {!shown&&<text class="sl-mark" x={x(bet.target)-6} y={y(guess)+(guess<1.6?-18:30)} text-anchor="end">Your guess</text>}
 </svg>;
}
function ScoreChart({values,previous}:{values:number[];previous?:number[]|undefined}){
 const x=(i:number)=>X0+18+i*(X1-X0-36)/8,y=(v:number)=>Y1-v*(Y1-Y0-8);
 const line=(list:number[])=>list.map((v,i)=>`${i?'L':'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
 return <svg class="sl-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Scores of nine models, smallest first: ${values.map(percent).join(', ')}.`}>
  {[0,.5,1].map(v=><g><path class="sl-grid" d={`M${X0} ${y(v)}H${X1}`}/><text class="sl-tick" x={X0-6} y={y(v)+6} text-anchor="end">{v*100}</text></g>)}
  <path class="sl-axis" d={`M${X0} ${Y0}V${Y1}H${X1}`}/>
  {family.map((n,i)=>i%2===0&&<text class="sl-tick" x={x(i)} y={Y1+22} text-anchor="middle">{amount(n)}</text>)}
  <text class="sl-tick" x={X1} y={Y1+45} text-anchor="end">Model size, in parameters</text>
  <text class="sl-tick" x={X0+8} y={Y0+6}>Score, out of 100</text>
  {previous&&<path class="sl-before" d={line(previous)}/>}
  <path class="sl-line" d={line(values)}/>
  {values.map((v,i)=><circle class="sl-dot is-score" cx={x(i)} cy={y(v)} r="7"/>)}
 </svg>;
}

type Step='size'|'size-shown'|'text'|'text-shown'|'answer'|'answer-shown'|'sudden'|'smooth'|'test'|'test-shown';
const order:Step[]=['size','size-shown','text','text-shown','answer','answer-shown','sudden','smooth','test','test-shown'];
export default function ScalingToy(){
 const touch=usePlayed('scaling-laws');
 const [step,setStep]=useState<Step>('size'),[guess,setGuess]=useState(startGuess(bets[0]));
 const [logX,setLogX]=useState(false),[logY,setLogY]=useState(false);
 const [misses,setMisses]=useState<number[]>([]),[picked,setPicked]=useState<number|null>(null);
 const [score,setScore]=useState<Score>('token'),[length,setLength]=useState(5),[stayed,setStayed]=useState<boolean|null>(null);
 const [result,setResult]=useState<GameResult|null>(null);
 const panel=useRef<HTMLDivElement>(null),moved=useRef(false),root=useRef<HTMLDivElement>(null);
 const inText=step==='text'||step==='text-shown',betting=order.indexOf(step)<4,part=betting?inText?2:1:3,seen=useRef(part);
 usePart(root,part);
 useLayoutEffect(()=>{if(!moved.current)return;moved.current=false;panel.current?.focus({preventScroll:true});if(seen.current===part)panel.current?.scrollIntoView({block:'nearest'});seen.current=part;},[step]);
 const go=(next:Step)=>{touch();moved.current=true;setStep(next);};
 const next=()=>go(order[order.indexOf(step)+1]!);
 const bet=bets[inText?1:0],shown=step==='size-shown'||step==='text-shown';
 const truth=lossOf(bet.law,bet.target);
 const lock=()=>{setMisses(m=>[...m,missBy(bet,guess)]);next();};
 const toText=()=>{setGuess(startGuess(bets[1]));setLogX(false);setLogY(false);go('text');};
 const lengthText=length===1?'1 token':`${length} tokens`,values=curve(score,length),sudden=looksSudden(values);
 const finish=()=>{
  const [first=0,second=0]=misses,right=(picked===rightOption?1:0)+(stayed?1:0),calls=rightCalls(second,right);
  setResult({slug:'scaling-laws',stars:scalingStars(second,right),score:{value:calls,max:3,label:'Right calls'},
   headline:second<=8?`I predicted a training run from smaller ones, ${off(second)}% off.`:`I missed the bigger training run by ${off(second)}%.`,
   detail:`You were ${off(first)}% off on ordinary axes and ${off(second)}% off with a choice of axes. ${right===2?'You also got both questions about sudden skills.':right===1?'You got one of the two questions about sudden skills.':'Both questions about sudden skills caught you out.'} The 2020 paper showed that loss falls along a smooth line, so small runs can predict a big one. Its advice on splitting a budget did not last: see Chinchilla.`,
   shareText:`I predicted a language model’s loss after far more reading, ${off(second)}% off the published scaling law.`});
 };
 const replay=()=>{setStep('size');setGuess(startGuess(bets[0]));setLogX(false);setLogY(false);setMisses([]);setPicked(null);setScore('token');setLength(5);setStayed(null);setResult(null);};
 const move=(value:number)=>{touch();setGuess(Math.min(HIGH,Math.max(LOW,Math.round(value*100)/100)));};
 const axes=<div class="sl-axes" role="group" aria-label="Chart axes">
  <button type="button" class="game-btn" aria-pressed={logX} onClick={()=>{touch();setLogX(!logX);}}>Across: ×10 steps</button>
  <button type="button" class="game-btn" aria-pressed={logY} onClick={()=>{touch();setLogY(!logY);}}>Up: steps multiply</button>
 </div>;
 return <div class="later-game sl-game" ref={root}>
  <GoalBar goal={betting?inText?'Predict the loss after more reading.':'Predict a bigger model’s loss: how badly it guesses the next piece of text.':'Make a sudden new skill appear, then vanish.'} status={result?'Done':betting?`Prediction ${inText?2:1} / 2`:'Part 2 / 2'}/>
  {result?<ResultCard result={result} onReplay={replay}/>:<div class={`sl-board is-${step}`}>
   <figure class="sl-figure" dir="ltr">
    {betting?<LossChart bet={bet} guess={guess} logX={logX} logY={logY} shown={shown}/>:<ScoreChart values={step==='answer'||step==='test'||step==='test-shown'?curve('token',1):step==='answer-shown'?curve('whole',QUESTION.length):values} previous={step==='answer'||step==='test'||step==='test-shown'?undefined:curve('token',1)}/>}
    {!betting&&step!=='answer'&&!step.startsWith('test')&&<figcaption>Dashed: the same nine models, scored one token at a time.</figcaption>}
   </figure>
   <div class="sl-panel" ref={panel} tabIndex={-1}>
    {(step==='size'||step==='text')&&<>
     <p class="sl-ask">{step==='size'?'Five models are trained. What loss will one ten times bigger reach?':'New question: same model, more reading. What loss after 20 billion tokens?'}</p>
     {step==='text'&&<><p class="sl-hint">Switch the axes until your ruler can touch every dot. Then trust the ruler.</p>{axes}</>}
     <label class="sl-slider" for="sl-guess"><span>Your guess for the loss</span> <output for="sl-guess">{guess.toFixed(2)}</output></label>
     <input id="sl-guess" type="range" dir="ltr" min={LOW} max={HIGH} step={.01} value={guess} aria-valuetext={`Loss ${guess.toFixed(2)}`} onInput={e=>move(+e.currentTarget.value)}/>
     <div class="sl-actions">
      <button type="button" class="game-btn" onClick={()=>move(guess-.02)}>Lower</button>
      <button type="button" class="game-btn" onClick={()=>move(guess+.02)}>Higher</button>
      <button type="button" class="game-btn is-primary" onClick={lock}>Lock in my guess</button>
     </div>
    </>}
    {shown&&<>
     <p class="sl-verdict"><strong>{`${off(misses.at(-1)??0)}% off`}</strong> {`The published fit gives ${truth.toFixed(2)}. You said ${guess.toFixed(2)}.`}</p>
     {step==='size-shown'?<><p>On these axes the trend bends, so there is nothing to lay a ruler on. Try the other axes. Your guess stays where it was.</p>{axes}<button type="button" class="game-btn is-primary" onClick={toText}>Predict again with new axes</button></>
      :<><p>{logX&&logY?'With both axes multiplying, the dots line up. Each time the text grows tenfold, the loss falls by the same share, about a fifth.':'The dots only line up when both axes multiply. Switch them on and see where the line was heading.'}</p>{axes}<button type="button" class="game-btn is-primary" onClick={next}>Does a smooth line mean no surprises?</button></>}
    </>}
    {step==='answer'&&<>
     <p class="sl-ask">These nine models improve smoothly, one token at a time. One gets 90% of tokens right. An answer is 20 tokens long, and all 20 must be right. How often is the whole answer right?</p>
     <div class="game-choices sl-choices" role="group" aria-label="How often the whole answer is right">{QUESTION.options.map(o=><button type="button" onClick={()=>{touch();setPicked(o);setScore('whole');setLength(QUESTION.length);next();}}>{`${o}%`}</button>)}</div>
    </>}
    {step==='answer-shown'&&<>
     <p class="sl-verdict"><strong>{picked===rightOption?'Right: 12%':`${picked}%? It is 12%`}</strong> <span dir="ltr">0.9 × 0.9 × … 20 times = 0.12</span></p>
     <p>Now score all nine that way. The small ones sit at zero, then the skill seems to switch on.</p>
     <button type="button" class="game-btn is-primary" onClick={()=>{setScore('token');setLength(5);next();}}>Give me the controls</button>
    </>}
    {(step==='sudden'||step==='smooth')&&<>
     <p class="sl-ask">{step==='sudden'?'Make the jump. The five smallest models must score 2% or less, and the biggest at least 25%.':'Now make the jump vanish. The models and the answer length stay as they are.'}</p>
     <div class="sl-axes" role="group" aria-label="How to score">
      <button type="button" class="game-btn" aria-pressed={score==='token'} onClick={()=>{touch();setScore('token');}}>Count each token</button>
      <button type="button" class="game-btn" aria-pressed={score==='whole'} onClick={()=>{touch();setScore('whole');}}>Whole answer or nothing</button>
     </div>
     <label class="sl-slider" for="sl-length"><span>Answer length</span> <output for="sl-length">{lengthText}</output></label>
     <input id="sl-length" type="range" dir="ltr" min={1} max={MAX_LENGTH} step={1} value={length} disabled={step==='smooth'} aria-valuetext={lengthText} onInput={e=>{touch();setLength(+e.currentTarget.value);}}/>
     <p class="sl-check" role="status">{`Fifth model: ${percent(values[4]!)}. Biggest: ${percent(values[8]!)}.`} {step==='sudden'?sudden?'That is a jump.':score==='token'?'A steady climb.':values[4]!>.02?'Still climbing early.':'Now even the biggest fails.':score==='token'?'The jump is gone.':'The jump is still there.'}</p>
     <button type="button" class="game-btn is-primary" disabled={step==='sudden'?!sudden:score!=='token'} onClick={next}>{step==='sudden'?'Keep this jump':'Is it always the score?'}</button>
    </>}
    {step==='test'&&<>
     <p class="sl-ask">Schaeffer and colleagues showed this in 2023. A year later, Du and colleagues re-marked two multiple-choice exams with smooth scores. What happened to the flat stretch?</p>
     <div class="game-choices sl-choices is-two" role="group" aria-label="What happened to the flat stretch">
      <button type="button" onClick={()=>{setStayed(false);next();}}>It became a smooth climb</button>
      <button type="button" onClick={()=>{setStayed(true);next();}}>It stayed flat, then rose</button>
     </div>
    </>}
    {step==='test-shown'&&<>
     <p class="sl-verdict"><strong>{stayed?'Right: it stayed flat.':'No, it stayed flat.'}</strong> On both exams, models did no better than guessing until their training loss fell to about 2.2. Then they improved, on every score tried.</p>
     <p>So some jumps come from the score, and some may not. Schaeffer’s team said the same: their result does not rule out real ones.</p>
     <button type="button" class="game-btn is-primary" onClick={finish}>See my result</button>
    </>}
   </div>
  </div>}
  <p class="toy-note">{betting?'Dots and answers come from the fit Kaplan et al. published in 2020, not from single training runs.':'The nine models’ token scores are a curve we chose. What the scoring does to them is exact arithmetic.'}</p>
 </div>;
}
