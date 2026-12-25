import '../../i18n/preact';
import '../../styles/games/chinchilla.css';
import {useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import ExperimentVisual from '../ExperimentVisual';
import {usePart} from '../game/usePart';
import FourTimes from './FourTimes';
import {starsFor,usePlayed} from './played';

// Chinchilla's loss form L = E + A/N^α + B/D^β with the coefficients refitted by Besiroglu et al. (2024).
export const law={E:1.8172,A:482.01,B:2085.43,alpha:0.3478,beta:0.3658};
export const lossAt=(params:number,tokens:number)=>law.E+law.A/params**law.alpha+law.B/tokens**law.beta;
export const tokensFor=(compute:number,params:number)=>compute/(6*params);
export function optimalParams(compute:number){
 const {A,B,alpha,beta}=law;
 return ((alpha*A)/(beta*B))**(1/(alpha+beta))*(compute/6)**(beta/(alpha+beta));
}
// With the best split, loss is E + k / C^γ. So any split's loss can be matched by a perfect split of a smaller budget,
// and that budget's share of the real one is the score: 53 means the same loss was there for 53% of the compute.
const gamma=law.alpha*law.beta/(law.alpha+law.beta);
export const lossGap=(params:number,compute:number)=>{const best=optimalParams(compute);return lossAt(params,tokensFor(compute,params))-lossAt(best,tokensFor(compute,best));};
export function roundScore(params:number,compute:number){
 const best=optimalParams(compute),floor=lossAt(best,tokensFor(compute,best))-law.E;
 return Math.round(100*(floor/(floor+lossGap(params,compute)))**(1/gamma));
}
export const chinchillaStars=(total:number)=>starsFor(total,[150,240,285]);
export const minLog=8,maxLog=12.3;
// A sum a second from each of 8 billion people, in years.
export const crowdYears=(compute:number)=>compute/8e9/31557600;
const years=(n:number)=>n>=1e6?`${(n/1e6).toFixed(1)} million`:(Math.round(n/100)*100).toLocaleString('en-US');
// `start` is where the slider waits: off the answer, on a different side from round to round, and never at an end.
export const budgets=[
 {name:'A small lab’s budget',compute:1e21,start:10.3,real:[{name:'Kaplan’s rule',params:4.74e9},{name:'New rule',params:2.8e9}]},
 {name:'GPT-3’s budget',compute:3.14e23,start:9.8,real:[{name:'GPT-3',params:175e9}]},
 {name:'Gopher’s budget',compute:5.76e23,start:11.7,real:[{name:'Gopher',params:280e9},{name:'Chinchilla',params:70e9}]}
];
export const gopherScore=()=>roundScore(280e9,budgets[2]!.compute);
export function formatCount(n:number){
 for(const [size,unit] of [[1e12,'T'],[1e9,'B'],[1e6,'M']] as const)if(n>=size*.995){const x=n/size;return `${x>=10?Math.round(x):Math.round(x*10)/10}${unit}`;}
 return String(Math.round(n));
}
export const formatCompute=(c:number)=>{const e=Math.floor(Math.log10(c));const m=Math.round(c/10**e*100)/100;return `${m===1?'':`${m} × `}10${[...String(e)].map(d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]).join('')}`;};

function LossChart({compute,pick,real}:{compute:number;pick:number;real:{name:string;params:number}[]}){
 const W=480,x0=44,x1=464,y0=24,y1=196;
 const best=optimalParams(compute),min=lossAt(best,tokensFor(compute,best)),span=.6;
 const x=(n:number)=>x0+(Math.log10(n)-minLog)/(maxLog-minLog)*(x1-x0);
 const y=(n:number)=>y1-8-Math.min(1,(lossAt(n,tokensFor(compute,n))-min)/span)*(y1-y0-8);
 const curve=Array.from({length:61},(_,i)=>10**(minLog+i/60*(maxLog-minLog))).map((n,i)=>`${i?'L':'M'}${x(n).toFixed(1)} ${y(n).toFixed(1)}`).join('');
 return <figure class="chin-chart" dir="ltr"><svg viewBox={`0 0 ${W} 246`} role="img" aria-label={`Loss across model sizes. Best: ${formatCount(best)} parameters. Yours: ${formatCount(pick)}.`}>
  <path d={`M${x0} ${y0-8}V${y1}H${x1}`} class="diagram-line"/>
  {[8,9,10,11,12].map(l=><text class="chin-tick" x={x(10**l)} y={y1+20} text-anchor="middle">{formatCount(10**l)}</text>)}
  <text class="chin-tick" x={x0+6} y={y0-10}>Loss (lower is better)</text>
  <text class="chin-tick" x={x1} y={y1+40} text-anchor="end">Model size (parameters)</text>
  <path d={curve} class="chin-curve"/>
  {real.map((m,i)=><g class="chin-real"><rect x={x(m.params)-6} y={y(m.params)-6} width="12" height="12"/><text x={x(m.params)} y={y(m.params)-18} text-anchor={i%2?'end':'start'}>{m.name}</text></g>)}
  <circle class="chin-best" cx={x(best)} cy={y(best)} r="9"/>
  <circle class="chin-pick" cx={x(pick)} cy={y(pick)} r="12"/>
 </svg><figcaption><span class="chin-key chin-key-best">Compute-optimal</span><span class="chin-key chin-key-pick">Your pick</span>{real.length>0&&<span class="chin-key chin-key-real">Published models</span>}</figcaption></figure>;
}

export default function Chinchilla(){
 const touch=usePlayed('chinchilla'),root=useRef<HTMLDivElement>(null);
 const [round,setRound]=useState(0);const [logN,setLogN]=useState(budgets[0]!.start);const [locked,setLocked]=useState(false);
 const [scores,setScores]=useState<number[]>([]);const [result,setResult]=useState<GameResult|null>(null);
 const budget=budgets[round]!,params=10**logN,tokens=tokensFor(budget.compute,params),best=optimalParams(budget.compute);
 usePart(root,round);
 const total=scores.reduce((a,b)=>a+b,0);
 const move=(value:number)=>{touch();setLogN(Math.min(maxLog,Math.max(minLog,Math.round(value*20)/20)));};
 const lock=()=>{touch();setLocked(true);setScores(s=>[...s,roundScore(params,budget.compute)]);};
 const next=()=>{
  if(round<budgets.length-1){setRound(round+1);setLogN(budgets[round+1]!.start);setLocked(false);return;}
  const stars=chinchillaStars(total),mine=scores[2]??0,beat=mine>gopherScore();
  setResult({slug:'chinchilla',stars,score:{value:total,max:300,label:'Score'},
   headline:mine<1?`I got less than 1% out of Gopher’s budget. Gopher got ${gopherScore()}% itself.`:beat?`I got ${mine}% out of Gopher’s budget. Gopher got ${gopherScore()}%.`:`I got ${mine}% out of Gopher’s budget. Gopher got ${gopherScore()}% itself.`,
   detail:`${stars===3?'You found the balance on every budget.':stars>0?'You came close on some budgets. About 20 tokens for each parameter works on all three.':'Your splits were far from the balance, which is about 20 tokens for each parameter.'} The 2022 Chinchilla paper replaced the advice to put most of a budget into size. With Gopher’s budget the best split is about ${formatCount(optimalParams(budgets[2]!.compute))} parameters. Gopher had 280B.`,
   shareText:mine<1?`I tried to split Gopher’s training budget and got less than 1% out of it. Gopher got ${gopherScore()}%, by the published loss formula.`:beat?`I split Gopher’s training budget better than Gopher did, by the published loss formula: ${mine}% against ${gopherScore()}%.`:`I tried to split Gopher’s training budget and got ${mine}% out of it. Gopher got ${gopherScore()}%, by the published loss formula.`});
 };
 const replay=()=>{setRound(0);setLogN(budgets[0]!.start);setLocked(false);setScores([]);setResult(null);};
 const ratio=tokens/params;
 return <div class="later-game chin-game" ref={root}>
  <GoalBar goal="Split each budget and waste as little as you can." status={result?'Done':`Budget ${round+1} / 3`} score={{value:total,max:300,label:'Score'}}/>
  {result?<ResultCard result={result} onReplay={replay}/>:<>
   <div class="chin-board">
    <div class="chin-controls">
     <p class="chin-budget"><strong>{budget.name}</strong> <span>{`${formatCompute(budget.compute)} sums (FLOPs): everyone on Earth doing one a second for ${years(crowdYears(budget.compute))} years.`}</span></p>
     <label class="chin-slider" for="chin-size"><span>Model size</span>
      <input id="chin-size" type="range" min={minLog} max={maxLog} step={0.05} value={logN} disabled={locked} aria-valuetext={`${formatCount(params)} parameters, ${formatCount(tokens)} tokens`} onInput={e=>move(+e.currentTarget.value)}/>
     </label>
     <div class="chin-readout"><span><b dir="ltr">{formatCount(params)}</b> parameters</span><span><b dir="ltr">{formatCount(tokens)}</b> training tokens</span><span><b dir="ltr">{ratio>=10?Math.round(ratio).toLocaleString('en-US'):ratio>=1?ratio.toFixed(1):ratio.toPrecision(1)}</b> tokens per parameter</span></div>
     {!locked&&<div class="chin-actions">
      <button type="button" class="game-btn" disabled={logN<=minLog} onClick={()=>move(logN-.05)}>Smaller model</button>
      <button type="button" class="game-btn" disabled={logN>=maxLog} onClick={()=>move(logN+.05)}>Bigger model</button>
      <button type="button" class="game-btn is-primary" onClick={lock}>Lock in this split</button>
     </div>}
    </div>
    <ExperimentVisual params={params} tokens={tokens} budgets={budgets.slice(0,round+1).map(b=>b.compute)} label={`${formatCount(params)} parameters trained on ${formatCount(tokens)} tokens.`}/>
   </div>
   {locked&&<div class="chin-reveal">
    <p class="chin-verdict" aria-live="polite"><strong>{scores[round]===0?'Less than 1% of the budget put to use':`${scores[round]}% of the budget put to use`}</strong> {scores[round]===100?`Nothing beats this split: about ${Math.round(tokensFor(budget.compute,best)/best)} tokens for each parameter.`:`Your loss is ${lossGap(params,budget.compute).toFixed(3)} above the best. ${scores[round]===0?'A perfect split could match it with less than 1% of the compute.':`A perfect split could match it with ${scores[round]}% of the compute.`} With the whole budget, the best split is ${formatCount(best)} parameters and ${formatCount(tokensFor(budget.compute,best))} tokens, about ${Math.round(tokensFor(budget.compute,best)/best)} tokens per parameter.`}</p>
    <LossChart compute={budget.compute} pick={params} real={budget.real}/>
    {round===0&&<p class="chin-history">Chinchilla’s authors trained both squares on this exact budget. Kaplan’s 2020 rule said 4.7B, theirs said 2.8B, and the smaller model ended with the lower loss.</p>}
    {round===2&&<><p class="chin-history">Gopher: 280B parameters, 300B tokens. Chinchilla: 70B parameters, 1.4T tokens. Same compute, and Chinchilla did better on most tests reported.</p>
     <div class="chin-rules"><p><b>This replaced Kaplan’s 2020 rule for splitting a budget.</b> With four times the compute, Kaplan’s rule makes the model 2.8 times bigger. This one doubles it, and doubles the reading.</p><FourTimes/></div></>}
    <button type="button" class="game-btn is-primary" onClick={next}>{round<2?'Next budget':'See my result'}</button>
   </div>}
  </>}
  <p class="toy-note">Loss and scores come from the Chinchilla paper’s formula, refitted by Besiroglu et al. in 2024. Real training runs vary.</p>
 </div>;
}
