import '../../i18n/preact';
import '../../styles/games/reasoning.css';
import {useEffect,useMemo,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {reducedMotion,usePlayed} from './played';
import Guess from './Guess';
import {FIRST_SHARES,KEY,ROUNDS,SUM,TRIES,aime,allStates,checker,depthFirst,firstGroup,guessPoints,learnFrom,linesPer,placeOf,puzzle,questions,reasoningStars,solutions,tally,treeSize,valueAt,vote,ways,type Puzzle} from './reasoning-sim';

const W=360,TOP=20;
// The whole tree is there from the start as faint dots. Opened states turn solid; a branch the player backed out of is crossed.
function LiveTree({puzzle,path,opened,dead,solved}:{puzzle:Puzzle;path:string;opened:string[];dead:string[];solved:boolean}){
 const gap=44,H=TOP+puzzle.moves*gap+22,x=(key:string)=>8+placeOf(puzzle,key)*(W-16),y=(key:string)=>TOP+key.length*gap;
 const on=(key:string)=>path.startsWith(key),edge=(key:string)=>`M${x(key.slice(0,-1))} ${y(key.slice(0,-1))}L${x(key)} ${y(key)}`;
 return <svg class="rs-tree" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Your search so far: ${opened.length} of ${treeSize(puzzle)} states opened, ${dead.length===1?'1 branch':`${dead.length} branches`} backed out of.`}>
  {allStates(puzzle).filter(k=>k&&!opened.includes(k)).map(k=><circle key={k} cx={x(k)} cy={y(k)} r="1.4" class="rs-ghost"/>)}
  {opened.filter(k=>k&&!on(k)).map(k=><path key={k} d={edge(k)} class="rs-edge is-dead"/>)}
  {opened.filter(k=>k&&on(k)).map(k=><path key={k} d={edge(k)} class="rs-edge is-path"/>)}
  {opened.filter(k=>k&&!on(k)).map(k=>dead.includes(k)?<path key={k} d={`M${x(k)-3.5} ${y(k)-3.5}l7 7m0 -7l-7 7`} class="rs-cross"/>:<circle key={k} cx={x(k)} cy={y(k)} r="3" class="rs-left"/>)}
  {opened.filter(on).map(k=><g key={k}><circle cx={x(k)} cy={y(k)} r="14" class={`rs-node${k===path?' is-now':''}${solved?' is-solved':''}`}/><text x={x(k)} y={y(k)+4.5} text-anchor="middle">{valueAt(puzzle,k)}</text></g>)}
 </svg>;
}

// Reward attempts by their final answer alone, then watch which way of working the model picks up.
const attempts8=firstGroup();
function Rewards({onPoints,onNext}:{onPoints:(more:number)=>void;onNext:()=>void}){
 const [marks,setMarks]=useState<boolean[]>(()=>attempts8.map(()=>false)),[given,setGiven]=useState(false),[bet,setBet]=useState<number|null>(null),[round,setRound]=useState(1);
 const history=useMemo(()=>given?learnFrom(marks):[FIRST_SHARES],[given]),panel=useRef<HTMLDivElement>(null);
 const right=attempts8.map(a=>a.answer===KEY),extra=marks.filter((m,i)=>m&&!right[i]).length,missed=marks.filter((m,i)=>!m&&right[i]).length;
 const running=bet!==null&&round<ROUNDS,done=round===ROUNDS,shares=history[given?round:0]!,last=history.at(-1)!,top=last.indexOf(Math.max(...last));
 useEffect(()=>{if(given)panel.current?.scrollIntoView({block:'nearest',behavior:reducedMotion()?'auto':'smooth'});},[given,done]);
 useEffect(()=>{
  if(!running)return undefined;
  if(reducedMotion()){setRound(ROUNDS);return undefined;}
  const timer=setInterval(()=>setRound(r=>Math.min(ROUNDS,r+1)),45);return ()=>clearInterval(timer);
 },[running]);
 const give=()=>{setGiven(true);if(!extra&&!missed)onPoints(10);};
 const place=(way:number)=>{setBet(way);if(way===top)onPoints(10);};
 return <div class="rs-train">
  <p>{`Now you train a small made-up model. It tried ${SUM.a} × ${SUM.b} + ${SUM.c} eight times. The answer key says ${KEY}. Reward every try that deserves it. The model will do more of what you reward.`}</p>
  <div class="rs-tries" role="group" aria-label="Eight tries">{attempts8.map((a,i)=><button type="button" class={given?right[i]===marks[i]?'':'is-wrong':''} aria-pressed={marks[i]} disabled={given} onClick={()=>setMarks(marks.map((m,k)=>k===i?!m:m))}>
   <b dir="ltr">{a.answer}</b><small>{marks[i]?'Rewarded':given?'No reward':'Reward?'}</small>{given&&<span>{ways[a.way]!.name}</span>}</button>)}</div>
  {!given?<button type="button" class="game-btn is-primary" onClick={give}>Train on these rewards</button>:<div class="rs-after" ref={panel} aria-live="polite">
   {bet===null?<><p><strong>{!extra&&!missed?'All eight marked right, +10.':'Some of these marks were off.'}</strong> {extra+missed>0&&<span>{`Wrong answers you rewarded: ${extra}. Right answers you left out: ${missed}. The model learns from those too.`}</span>} <span>Each try now shows how the model worked. You never saw that when you gave the rewards.</span></p>
    <p>{`From here a rule rewards every right answer and nothing else. After ${ROUNDS} rounds, how will the model work most often?`}</p>
    <div class="game-choices rs-bets" role="group" aria-label="Your bet">{ways.map((w,i)=><button type="button" onClick={()=>place(i)}>{w.name}</button>)}</div></>:null}
   <div class="rs-shares" role="img" aria-label={`After ${round} of ${ROUNDS} rounds: ${ways.map((w,i)=>`${w.name} ${Math.round(shares[i]!*100)}%`).join(', ')}.`}>
    <p>{`Round ${round} of ${ROUNDS}. Lines per answer: ${linesPer(shares).toFixed(1)}`}</p>
    {ways.map((w,i)=><div class={bet===i?'is-bet':''}><span>{w.name}</span><span class="game-meter-track"><span class="game-meter-fill" style={`--value:${shares[i]}`}/></span><b>{`${Math.round(shares[i]!*100)}%`}</b></div>)}</div>
   {done&&<><p><strong>{bet===top?'You called it, +10.':`No, it was “${ways[top]!.name}”.`}</strong> {`Nobody asked for longer answers. They grew from ${linesPer(FIRST_SHARES).toFixed(1)} lines to ${linesPer(last).toFixed(1)} because tries that checked their work were right more often, and so earned more rewards.`}</p>
    <p>DeepSeek-AI did this with a real model, R1-Zero. It rewarded right final answers and a set layout, and never scored the reasoning itself. During training its answers grew longer, and its score on AIME 2024, a hard math exam, rose from 15.6% to 77.9%.</p>
    <button type="button" class="game-btn is-primary" onClick={onNext}>Hide the answer key</button></>}
  </div>}
 </div>;
}

function Pile({q,n,ask}:{q:number;n:number;ask:string}){
 const question=questions[q]!,counts=n?tally(q,n):question.answers.map(()=>0),voted=n?vote(q,n):-1,found=n>0&&checker(q,n);
 return <section class="rs-question"><h3>{question.name}</h3><p class="rs-exam">{question.text}</p><p>{ask}</p>
  <svg viewBox="0 0 300 158" role="img" aria-label={n?`Attempts: ${n}. Votes: ${question.answers.map((a,i)=>`${a} got ${counts[i]}`).join(', ')}. The right answer is ${question.answers[0]}.`:'No attempts yet.'}>
   <path d="M0 116H300" class="rs-axis"/>
   {question.answers.map((a,i)=>{const cx=37+i*75;return <g>
    {Array.from({length:counts[i]!},(_,j)=><circle cx={cx-20+(j%5)*10} cy={110-Math.floor(j/5)*10} r="4" class={i===0?'rs-dot is-right':'rs-dot'}/>)}
    <text x={cx} y="134" text-anchor="middle" class={i===0?'rs-truth':''}>{i===0?`${a} ✓`:a}</text>
    {voted===i&&<text x={cx} y="152" text-anchor="middle" class="rs-voted">most votes</text>}</g>;})}
  </svg>
  {n>0&&<ul class="rs-pickers"><li data-ok={voted===0}><span>Voting</span><b>{voted===0?'Right ✓':'Wrong ✗'}</b></li><li data-ok={found}><span>Perfect checker</span><b>{found?'Right ✓':'Nothing right yet ✗'}</b></li></ul>}
 </section>;
}

function AimeChart({guess,shown}:{guess:[number,number];shown:boolean}){
 const x=(n:number)=>52+Math.log10(n)/3*282,y=(v:number)=>16+(100-v)/50*170;
 const mine=[[1,aime.one],[64,guess[0]],[1000,guess[1]]] as const,real=[[1,aime.one],[64,aime.consensus],[1000,aime.rerank]] as const;
 const line=(points:readonly (readonly [number,number])[])=>'M'+points.map(([n,v])=>`${x(n)} ${y(v)}`).join('L');
 return <figure class="rs-aime"><svg viewBox="0 0 360 232" role="img" aria-label={shown?'o1 on AIME 2024: 74% with one attempt, 83% with a vote among 64, 93% with 1,000 attempts and a learned scorer.':`o1 on AIME 2024: 74% with one attempt. Your guesses are ${guess[0]}% at 64 and ${guess[1]}% at 1,000.`}>
   {[50,60,70,80,90,100].map(v=><g><path d={`M40 ${y(v)}H350`} class="rs-grid"/><text x="34" y={y(v)+4} text-anchor="end">{v}</text></g>)}
   {[[1,'1'],[64,'64'],[1000,'1,000']].map(([n,name])=><text x={x(n as number)} y="206" text-anchor="middle">{name}</text>)}
   <text x="195" y="226" text-anchor="middle">Attempts per problem</text>
   <path d={line(mine)} class="rs-guess-line"/>{mine.slice(1).map(([n,v])=><path d={`M${x(n)-7} ${y(v)-7}h14v14h-14Z`} class="rs-guess"/>)}
   {shown&&<path d={line(real)} class="rs-real-line"/>}
   {(shown?real:real.slice(0,1)).map(([n,v])=><g><circle cx={x(n)} cy={y(v)} r="7" class="rs-real"/><text x={x(n)+(n===1000?6:n===1?12:4)} y={y(v)+(n===1?18:26)} text-anchor={n===1000?'end':'start'} class="rs-value">{`${v}%`}</text></g>)}
  </svg><figcaption><span><i class="rs-key-guess" aria-hidden="true"/>Your guess</span><span><i class="rs-key-real" aria-hidden="true"/>o1, published</span></figcaption></figure>;
}

type Stage='search'|'reward'|'vote'|'aime';
const parts:Stage[]=['search','reward','vote','aime'];
const bets=['Voting','The perfect checker','Both'] as const;
export default function Reasoning(){
 const touch=usePlayed('reasoning');
 const [stage,setStage]=useState<Stage>('search');
 const [path,setPath]=useState('');const [opened,setOpened]=useState<string[]>(['']);const [dead,setDead]=useState<string[]>([]);
 const [state,setState]=useState<'play'|'solved'|'shown'>('play');const [points,setPoints]=useState(0);
 const [bet,setBet]=useState<number|null>(null);const [bought,setBought]=useState(0);
 const [guess,setGuess]=useState<[number,number]>([74,74]);const [shown,setShown]=useState(false);
 const [result,setResult]=useState<GameResult|null>(null);
 const value=valueAt(puzzle,path),full=path.length===puzzle.moves,after=useRef<HTMLDivElement>(null),root=useRef<HTMLDivElement>(null);
 usePart(root,stage);
 useEffect(()=>{if(state!=='play'||shown)after.current?.scrollIntoView({block:'nearest',behavior:reducedMotion()?'auto':'smooth'});},[state,shown]);
 const open=(keys:string[])=>setOpened(o=>[...o,...keys.filter(k=>!o.includes(k))]);
 const press=(i:number)=>{
  if(state!=='play'||full)return;touch();
  const next=path+i;setPath(next);open([next]);setDead(d=>d.filter(k=>k!==next));
  if(next.length===puzzle.moves&&valueAt(puzzle,next)===puzzle.target){setState('solved');setPoints(p=>p+20);}
 };
 const undo=()=>{touch();setDead(d=>d.includes(path)?d:[...d,path]);setPath(path.slice(0,-1));};
 const reveal=()=>{touch();const key=solutions(puzzle)[0]!;open(Array.from({length:key.length},(_,i)=>key.slice(0,i+1)));setDead(d=>d.filter(k=>!key.startsWith(k)));setPath(key);setState('shown');};
 const buy=(n:number)=>{touch();setBought(n);if(n===64&&bet===1)setPoints(p=>p+20);};
 const lock=()=>{touch();setShown(true);setPoints(p=>p+guessPoints(guess[0],aime.consensus)+guessPoints(guess[1],aime.rerank));};
 const offs=[guess[0]-aime.consensus,guess[1]-aime.rerank];
 const finish=()=>setResult({slug:'reasoning',stars:reasoningStars(points),score:{value:points,max:100,label:'Points'},
  headline:`I predicted ${guess[0]}% and ${guess[1]}%. o1 scored 83% and 93%.`,
  detail:`${Math.max(...offs.map(Math.abs))<=3?'You judged well how much extra attempts buy.':offs.every(d=>d<=0)?'Extra attempts helped o1 more than you expected.':offs.every(d=>d>=0)?'Extra attempts helped o1 less than you expected.':'You were high on one guess and low on the other.'} The DeepSeek-R1 paper (2025) showed that a model can learn to write out its reasoning from rewards for right final answers, with no worked examples to copy.`,
  shareText:`How much does thinking longer buy? o1 went from 74% to 83% on AIME by voting over 64 tries, and to 93% with 1,000 tries and a learned scorer. I guessed ${guess[0]}% and ${guess[1]}%.`});
 const replay=()=>{setStage('search');setPath('');setOpened(['']);setDead([]);setState('play');setPoints(0);setBet(null);setBought(0);setGuess([74,74]);setShown(false);setResult(null);};
 const goal=stage==='search'?'Reach the target in exactly the moves allowed. Every path you try grows the tree.':stage==='reward'?'Reward right answers and see how the model changes.':stage==='vote'?'Now nobody shows the model its target. Bet on who can pick the right answer from its attempts.':'Predict how far extra attempts lift a real reasoning model.';
 const status=result?'Done':`Part ${parts.indexOf(stage)+1} / 4`;
 return <div class="later-game rs-game" ref={root}>
  <GoalBar goal={goal} status={status} score={{value:points,max:100,label:'Points'}}/>
  {result?<ResultCard result={result} onReplay={replay}/>:stage==='search'?<div class="rs-search">
   <div class="rs-board">
    <div class="rs-numbers" dir="ltr"><span><small>From</small><b>{puzzle.start}</b></span><span class="rs-now"><small>Now</small><b>{value}</b></span><span><small>Target</small><b>{puzzle.target}</b></span></div>
    <p class="rs-moves">{`Exactly ${puzzle.moves} moves · ${puzzle.moves-path.length} left`}</p>
    <div class="rs-ops" role="group" aria-label="Moves">{puzzle.ops.map((o,i)=>{const tried=!full&&dead.includes(path+i);return <button type="button" class="game-btn" disabled={state!=='play'||full} onClick={()=>press(i)}><span dir="ltr">{o.label}</span>{tried&&<small>tried</small>}</button>;})}
     <button type="button" class="game-btn rs-undo" disabled={state!=='play'||!path} onClick={undo}>Undo</button></div>
    <p class="rs-message" aria-live="polite">{state==='solved'?'Solved.':state==='shown'?`The path was ${[...path].map(i=>puzzle.ops[+i]!.label).join(' ')}.`:full?`That ends at ${value}, not ${puzzle.target}. Undo to back out.`:''}</p>
    {state==='play'&&<button type="button" class="rs-give" onClick={reveal}>Show me the path</button>}
   </div>
   <figure class="rs-figure"><LiveTree puzzle={puzzle} path={path} opened={opened} dead={dead} solved={state!=='play'}/>
    <figcaption>{`You have opened ${opened.length} of ${treeSize(puzzle)} states.`} {dead.length>0&&<span>A cross marks a branch you backed out of.</span>}</figcaption></figure>
   {state!=='play'&&<div class="rs-after" ref={after}><p>{`A blind search that tries the buttons in order opens ${depthFirst(puzzle)}.`} {state==='shown'?'You looked at the path, so this one earns no points.':'You could stop because the target was printed on the board.'}</p>
    <button type="button" class="game-btn is-primary" onClick={()=>setStage('reward')}>Reward a model</button></div>}
  </div>:stage==='reward'?<Rewards onPoints={more=>{touch();if(more)setPoints(p=>p+more);}} onNext={()=>setStage('vote')}/>:stage==='vote'?<div class="rs-vote">
   <p>A model answers the same two exam questions again and again. We know which answer is right. It does not. After 64 attempts at each, who picks the right answer to the second one?</p>
   <div class="game-choices rs-bets" role="group" aria-label="Your bet">{bets.map((name,i)=><button type="button" aria-pressed={bet===i} disabled={bought>0} onClick={()=>{touch();setBet(i);}}>{name}</button>)}</div>
   <div class="rs-buy"><span>Buy attempts</span>{TRIES.map(n=><button type="button" class="game-btn" aria-pressed={bought===n} disabled={bet===null||n<bought} onClick={()=>buy(n)}>{n}</button>)}<span class="rs-cost" role="status">{bought?`Computing time: ${bought} ×`:bet===null?'Bet first.':'Start with 1.'}</span></div>
   <div class="rs-piles"><Pile q={0} n={bought} ask="One attempt is right 55% of the time."/><Pile q={1} n={bought} ask="One attempt is right 20% of the time. One wrong answer turns up 45% of the time."/></div>
   {bought===64&&<div class="rs-after" aria-live="polite"><p><strong>{bet===1?'You called it.':'Only the checker got the second one.'}</strong> More attempts make the most popular answer win, even when it is wrong. A checker needs one right attempt in the pile, but it has to know a right answer when it sees one. Most questions come without that checker.</p>
    <button type="button" class="game-btn is-primary" onClick={()=>setStage('aime')}>What did a real model do?</button></div>}
  </div>:<div class="rs-real-stage">
   <AimeChart guess={guess} shown={shown}/>
   <div class="rs-bet"><p>OpenAI tested o1 on AIME 2024, a hard math exam for US high-school students. One attempt per problem solved 74%. GPT-4o solved 12%.</p>
   {shown?<div class="rs-after" ref={after} aria-live="polite"><p><strong>Voting: 83%.</strong> {`You said ${guess[0]}%. That is 64 times the computing for 9 more points.`}</p><p><strong>Learned scorer: 93%.</strong> {`You said ${guess[1]}%. The scorer is trained to guess which attempt looks right. It has no answer key.`}</p>
     <button type="button" class="game-btn is-primary" onClick={finish}>See my result</button></div>
    :<><Guess id="rs-64" label="64 attempts, most common answer wins" value={guess[0]} min={50} onInput={v=>{touch();setGuess([v,guess[1]]);}}/>
     <Guess id="rs-1000" label="1,000 attempts, a learned scorer picks one" value={guess[1]} min={50} onInput={v=>{touch();setGuess([guess[0],v]);}}/>
     <button type="button" class="game-btn is-primary" onClick={lock}>Lock in both</button></>}</div>
  </div>}
  <p class="toy-note">The number puzzle, the model you train and the two piles are ours. o1 reasons in text and draws no tree. The o1 and GPT-4o scores are OpenAI’s. The R1-Zero scores are DeepSeek-AI’s.</p>
 </div>;
}
