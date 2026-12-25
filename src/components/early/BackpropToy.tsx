import '../../i18n/preact';
import '../../styles/games/backpropagation.css';
import {useEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {useGameActive} from '../game/useGameActive';
import {markPlayed} from '../../lib/progress';
import BackpropNet,{signed,wireName} from './BackpropNet';
import {LIMIT,MAX_POINTS,MIRRORS,OUT_BIAS,PAPER_SWEEPS,PATIENCE,ROWS,STUCK_SEED,blamePoints,blameRounds,blameStars,flatFor,forward,handStory,indexOf,isDoubling,isMirror,learned,measure,pairs,randomNet,ratio,roundNet,rowGradient,seeded,startRun,sweep,wayDown,type Hand,type Net,type Report,type Row,type Run,type Way} from './backprop-game';
const slug='backpropagation',MOVES=6,HAND_SEED=123;
const FIRST_ROW:Row=[1,0,1,1,0,1];
const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const whole=(value:number)=>value.toLocaleString('en-US');
const freshNet=()=>randomNet(seeded(Math.floor(Math.random()*2**32)));
const saysNoToAll=(report:Report)=>report.mirrors===0&&report.right===ROWS-MIRRORS;
const flip=(row:Row,light:number)=>row.map((on,i)=>i===light?1-on:on);
// Sweeps per frame. With reduced motion the drawing jumps between these sweeps instead.
const speeds=[{label:'Slow',step:2,wait:1400},{label:'Normal',step:8,wait:900},{label:'Fast',step:40,wait:350}];
const snapshots=[100,400,800,1200,1800,2600,3600,5000];

// Every possible row at once: the left three lights pick the line, the right three (mirrored) the column.
function RowMap({net,row}:{net:Net;row:Row}){
 const now=indexOf(row);
 return <figure class="bp-map">
  <svg viewBox="0 0 164 164" role="img" aria-label="All 64 rows. A filled square means the network says yes.">
   {Array.from({length:ROWS},(_,cell)=>{
    const a=cell>>3,b=cell&7,bits=[a>>2&1,a>>1&1,a&1,b&1,b>>1&1,b>>2&1],{out}=forward(net,bits);
    const x=2+b*20,y=2+a*20,size=Math.max(1.5,15*out),wrong=(out>.5)!==(a===b);
    return <g key={cell}>
     <rect x={x+.75} y={y+.75} width="18.5" height="18.5" class={a===b?'bp-cell is-mirror':'bp-cell'}/>
     <rect x={x+10-size/2} y={y+10-size/2} width={size} height={size} class={wrong?'bp-fill is-wrong':'bp-fill'}/>
     {indexOf(bits)===now&&<rect x={x-1} y={y-1} width="22" height="22" class="bp-here"/>}
    </g>;
   })}
  </svg>
  <figcaption>All 64 rows. A full square is a yes. Only the outlined diagonal, the 8 mirrors, should be full.</figcaption>
 </figure>;
}

function Curve({run,past,hand}:{run:Run;past:number[][];hand:Hand}){
 const span=Math.max(2000,Math.ceil(Math.max(run.sweeps,...past.map(line=>line.length-1))/1000)*1000);
 const x=(sweeps:number)=>26+sweeps/span*288,y=(error:number)=>106-Math.min(error,12)/12*92;
 const line=(errors:number[])=>{
  const step=Math.max(1,Math.floor(errors.length/240));let path='';
  for(let i=0;i<errors.length;i+=step)path+=`${i?'L':'M'}${x(i).toFixed(1)} ${y(errors[i]!).toFixed(1)}`;
  return `${path}L${x(errors.length-1).toFixed(1)} ${y(errors.at(-1)!).toFixed(1)}`;
 };
 // “1986” has the strip above the plot to itself. The player’s label sits over their line, or under it near the top.
 const level=y(hand.lowest),handY=level<36?level+14:y(Math.max(hand.lowest,4))-8;
 return <figure class="bp-curve"><svg viewBox="0 0 320 128" role="img" aria-label={`Error after ${whole(run.sweeps)} sweeps: ${run.report.error.toFixed(2)}`}>
  <path d="M26 10V106H314" class="bp-axis"/>
  {[0,4,8,12].map(value=><text key={value} x="20" y={y(value)+4} text-anchor="end" class="bp-label">{value}</text>)}
  <path d={`M${x(PAPER_SWEEPS)} 18V106`} class="bp-guide"/><text x={x(PAPER_SWEEPS)+4} y="10" class="bp-label">1986: 1,425</text>
  <text x="26" y="123" class="bp-label">0</text><text x="314" y="123" text-anchor="end" class="bp-label">{`${whole(span)} sweeps`}</text>
  {past.map((errors,i)=><path key={i} d={line(errors)} class="bp-past"/>)}
  <path d={line(run.errors)} class="bp-now"/>
  {hand.moves>0&&<><path d={`M26 ${level}H314`} class="bp-hand"/><text x="312" y={handY} text-anchor="end" class="bp-label bp-halo">{`you: ${hand.lowest.toFixed(2)}`}</text></>}
 </svg><figcaption>Error, sweep by sweep.</figcaption></figure>;
}

function Readout({items}:{items:[string,string][]}){
 return <dl class="bp-readout">{items.map(([name,value])=><div key={name}><dt>{name}</dt><dd dir="ltr">{value}</dd></div>)}</dl>;
}
const Legend=({back=false}:{back?:boolean})=><p class="bp-legend">
 <span><i class="is-plus" aria-hidden="true">{back?'▲':'+'}</i>{back?'should go up':'turns the next unit up'}</span>
 <span><i class="is-minus" aria-hidden="true">{back?'▼':'−'}</i>{back?'should go down':'turns it down'}</span>
 <span>{back?'thicker: more blame':'thicker: stronger'}</span>
</p>;

type ActProps={touch:()=>void};
function ByHand({touch,onDone,onMove}:ActProps&{onDone:(hand:Hand)=>void;onMove:(moves:number)=>void}){
 const [net,setNet]=useState<Net>(()=>randomNet(seeded(HAND_SEED)));
 const [row,setRow]=useState(FIRST_ROW);
 const [selected,setSelected]=useState(OUT_BIAS);
 const [moves,setMoves]=useState(0);
 const last=useRef(-1),best=useRef(Infinity),start=useRef(0);
 const report=measure(net),left=MOVES-moves;
 // One move is one weight, moved as far as you like. Touching another weight starts the next move.
 const change=(id:number,value:number)=>{
  touch();
  if(value===net[id])return;
  if(id!==last.current){if(left===0)return;last.current=id;setMoves(moves+1);onMove(moves+1);}
  const next=net.map((weight,i)=>i===id?value:weight);
  best.current=Math.min(best.current,measure(next).error);setNet(next);
 };
 const locked=left===0&&selected!==last.current;
 const wrongYes=ROWS-MIRRORS-(report.right-report.mirrors);
 const line=saysNoToAll(report)?'56 of 64 right, by saying no to every row. It has not found one mirror.'
  :report.mirrors===MIRRORS&&wrongYes===ROWS-MIRRORS?'It says yes to every row, so it gets the 8 mirrors and nothing else.'
  :report.right===ROWS?'All 64 right. By hand!'
  :wrongYes===1?`It finds ${report.mirrors} of the 8 mirrors and wrongly says yes to 1 other row.`
  :`It finds ${report.mirrors} of the 8 mirrors and wrongly says yes to ${wrongYes} other rows.`;
 start.current||=report.error;
 return <div class="bp-stage">
  <div class="bp-head">
   <p class="bp-mirror-line">{isMirror(row)?'These six lights are a mirror: the right half reflects the left.':'These six lights are not a mirror: the right half does not reflect the left.'}</p>
   <Readout items={[['Error',report.error.toFixed(2)],['Right',`${report.right} / ${ROWS}`],['Moves left',String(left)]]}/>
  </div>
  <div class="bp-dial">
   <label for="bp-weight">{wireName(selected)}</label><output for="bp-weight" dir="ltr">{signed(net[selected]!)}</output>
   <button type="button" class="game-btn" aria-label="Lower this weight" disabled={locked} onClick={()=>change(selected,Math.max(-LIMIT,Math.round((net[selected]!-1)*10)/10))}>−</button>
   <input id="bp-weight" type="range" min={-LIMIT} max={LIMIT} step="0.1" value={net[selected]!} disabled={locked} onInput={event=>change(selected,Number(event.currentTarget.value))}/>
   <button type="button" class="game-btn" aria-label="Raise this weight" disabled={locked} onClick={()=>change(selected,Math.min(LIMIT,Math.round((net[selected]!+1)*10)/10))}>+</button>
  </div>
  <BackpropNet net={net} row={row} selected={selected} onSelect={setSelected} onWeight={change} onLight={light=>{touch();setRow(flip(row,light));}} error={report.error}/>
  <div class="bp-side">
   <p class="bp-line" role="status">{line}</p>
   <p class="bp-small">Each number is a weight: how hard one part pushes the next. A hidden unit adds up the pushes that reach it. A bias is a push that is always on.</p>
   {left===0&&<p class="bp-small">That was your last move. You can still adjust the same connection.</p>}
   <button type="button" class={`game-btn${left===0?' is-primary':''}`} onClick={()=>onDone({start:start.current,lowest:best.current,moves})}>{left===0?'Now see who is to blame':'I give up'}</button>
   <RowMap net={net} row={row}/>
  </div>
  <Legend/>
 </div>;
}

const lessons=[
 'The error reaches the answer’s own connections first, at full strength. Going further back it is multiplied by small weights and shrinks. Light 5 was off, so C carried nothing and takes no blame.',
 'A and D are thick lines, but their lights were off. They carried nothing, so they take no blame. The answer was too low, and a hidden unit pushes it down, so the unit has to be quieter: C goes down.',
 'The answer was too high, so a hidden unit has to wake up and push it down: D goes up. The bottom unit is close to 0, where it barely reacts, so B gets a smaller share. Light 5 was off, so C gets none.',
];
function Blame({onDone,onPoints,hand}:{onDone:(points:number)=>void;onPoints:(round:number,points:number)=>void;hand:Hand}){
 const [round,setRound]=useState(0);
 const [pick,setPick]=useState<number>();
 const [way,setWay]=useState<Way>();
 const [reach,setReach]=useState(0);
 const [weights,setWeights]=useState(false);
 const [points,setPoints]=useState(0);
 const puzzle=blameRounds[round]!;
 const nets=useRef<Net[]>([]);const net=nets.current[round]??=roundNet(puzzle);
 const tale=handStory(hand);
 const slopes=rowGradient(net,puzzle.row),{out}=forward(net,puzzle.row),mirror=isMirror(puzzle.row);
 const sent=reach>0,done=reach>1,next=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(reach!==1)return;
  const timer=setTimeout(()=>setReach(2),reduced()?0:300);return ()=>clearTimeout(timer);
 },[reach]);
 useEffect(()=>{if(done)next.current?.focus({preventScroll:true});},[done]);
 const gained=pick===undefined||way===undefined?0:blamePoints(slopes,puzzle.picks,pick,way);
 const send=()=>{setReach(1);setPoints(points+gained);onPoints(round,points+gained);};
 const forth=()=>{
  if(round+1===blameRounds.length)return onDone(points);
  setRound(round+1);setPick(undefined);setWay(undefined);setReach(0);setWeights(false);onPoints(round+1,points);
 };
 const most=puzzle.picks.reduce((a,b)=>Math.abs(slopes[b]!)>Math.abs(slopes[a]!)?b:a),letter=(id:number)=>'ABCD'[puzzle.picks.indexOf(id)]!;
 return <div class="bp-stage">
  <Readout items={[['It said',out.toFixed(2)],['It should say',mirror?'1':'0'],['Points',`${points} / ${MAX_POINTS}`]]}/>
  <BackpropNet net={net} row={puzzle.row} picks={puzzle.picks} selected={pick} {...(sent?{}:{onPick:setPick})} slopes={sent&&!weights?slopes:undefined} reach={reach}/>
  <div class="bp-side">
   {round===0&&!sent&&<p class="bp-small"><span>{tale==='better'?`By hand you got the error down from ${hand.start.toFixed(2)} to ${hand.lowest.toFixed(2)}.`:tale==='worse'?`None of your moves got the error below ${hand.start.toFixed(2)}, where it started.`:`You left the numbers alone, so the error is still ${hand.start.toFixed(2)}.`}</span> <span>Getting all 64 right takes nearly all 17 numbers at once. So stop guessing and ask one mistake where it came from.</span></p>}
   <p class="bp-line">{mirror?'These lights are a mirror, and it said no.':'These lights are not a mirror, and it said yes.'}</p>
   {!sent?<>
    <p class="bp-ask" id="bp-ask-pick">Which of these four connections deserves the most blame?</p>
    <div class="bp-picks" role="group" aria-labelledby="bp-ask-pick">{puzzle.picks.map(id=><button type="button" key={id} aria-pressed={pick===id} onClick={()=>setPick(id)}><b aria-hidden="true">{letter(id)}</b><span>{wireName(id)}</span></button>)}</div>
    <p class="bp-ask" id="bp-ask-way">Which way should it move?</p>
    <div class="bp-ways" role="group" aria-labelledby="bp-ask-way">
     <button type="button" class="game-btn" aria-pressed={way===1} onClick={()=>setWay(1)}><span aria-hidden="true">▲</span><span>Up</span></button>
     <button type="button" class="game-btn" aria-pressed={way===-1} onClick={()=>setWay(-1)}><span aria-hidden="true">▼</span><span>Down</span></button>
    </div>
    <button type="button" class="game-btn is-primary" disabled={pick===undefined||way===undefined} onClick={send}>Send the error back</button>
   </>:<>
    <p class="bp-line" role="status">{done?wayDown(slopes[most]!)>0?`${gained} of 3 points. Of the four, ${letter(most)} takes the most blame and should go up.`:`${gained} of 3 points. Of the four, ${letter(most)} takes the most blame and should go down.`:''}</p>
    {done&&<>{gained<3&&<p>{slopes[pick!]===0?`You picked ${letter(pick!)}. Its light was off, so it carried nothing and takes no blame.`:pick!==most?way===wayDown(slopes[pick!]!)?`You picked ${letter(pick!)}. It takes some of the blame, but less.`:`You picked ${letter(pick!)}. It takes some of the blame, but less, and it should go the other way.`:`You picked ${letter(pick!)}, the right one. But it should go the other way.`}</p>}<p>{lessons[round]}</p>
    <div class="bp-row"><button type="button" class="game-btn is-primary" ref={next} onClick={forth}>{round+1<blameRounds.length?'Next mistake':'Now let it learn'}</button>
    <button type="button" class="game-btn" aria-pressed={weights} onClick={()=>setWeights(!weights)}>Show the weights</button></div></>}
   </>}
  </div>
  <Legend back={sent&&!weights}/>
 </div>;
}

type Phase='ready'|'running'|'paused'|'learned'|'stuck';
function Learn({hand,active,onStatus,onDone}:{hand:Hand;active:boolean;onStatus:(status:string)=>void;onDone:(sweeps:number,error:number)=>void}){
 const run=useRef<Run>();run.current??=startRun(freshNet());
 const [,draw]=useState(0);
 const [phase,setPhase]=useState<Phase>('ready');
 const [speed,setSpeed]=useState(1);
 const [limit,setLimit]=useState(PATIENCE);
 const [past,setPast]=useState<number[][]>([]);
 const [tally,setTally]=useState({starts:1,learned:0});
 const [best,setBest]=useState<{sweeps:number;error:number}>();
 const [row,setRow]=useState(FIRST_ROW);
 const [tried,setTried]=useState(false);
 const go=useRef<HTMLButtonElement>(null),found=useRef<HTMLHeadingElement>(null);
 const now=run.current,running=phase==='running'&&active,{step,wait}=speeds[speed]!;
 useEffect(()=>{go.current?.focus({preventScroll:true});},[]);
 useEffect(()=>{
  if(!running)return;
  const jump=reduced();let handle=0;
  const advance=()=>{
   const current=run.current!,goal=Math.min(limit,jump?snapshots.find(at=>at>current.sweeps)??limit:current.sweeps+step);
   while(current.sweeps<goal&&!learned(current))sweep(current);
   draw(n=>n+1);
   if(learned(current)){setPhase('learned');setBest({sweeps:current.sweeps,error:current.report.error});setTally(t=>({...t,learned:t.learned+1}));}
   else if(current.sweeps>=limit)setPhase('stuck');
   else plan();
  };
  const plan=()=>{handle=jump?window.setTimeout(advance,wait):requestAnimationFrame(advance);};
  plan();
  return ()=>jump?clearTimeout(handle):cancelAnimationFrame(handle);
 },[running,step,wait,limit]);
 useEffect(()=>{if(phase==='learned')found.current?.focus({preventScroll:true});},[phase]);
 useEffect(()=>{onStatus(phase==='learned'?'It learned the job.':phase==='stuck'?'This start is stuck.':phase==='running'?'Learning…':phase==='paused'?'Paused.':'Press “Go”.');},[phase]);
 const start=(net:Net)=>{
  if(now.sweeps)setPast(lines=>[...lines.slice(-4),now.errors]);
  setTally(t=>now.sweeps?{...t,starts:t.starts+1}:t);
  run.current=startRun(net);setLimit(PATIENCE);setTried(false);setPhase('running');
 };
 const {error,right}=now.report,flat=phase!=='learned'&&saysNoToAll(now.report)&&flatFor(now)>=250;
 const line=phase==='learned'?`Learned in ${whole(now.sweeps)} sweeps, and all 64 rows are right. The run in the paper took ${whole(PAPER_SWEEPS)}.`
  :phase==='stuck'?saysNoToAll(now.report)?`Stuck. After ${whole(now.sweeps)} sweeps it still says no to every row.`:`Not there yet. After ${whole(now.sweeps)} sweeps, ${right} of 64 rows are right.`
  :flat?'Stuck for now. It says no to every row, the same flat stretch you can reach by hand. No small change helps much from here.'
  :phase==='ready'?'New random weights. It knows nothing yet. One sweep is one look at all 64 rows.'
  :'Each sweep reads all 64 rows, sends every error back and moves all 17 weights at once.';
 const {out}=forward(now.net,row),yes=out>.5,mirror=isMirror(row),sizes=ratio(now.net).map(size=>size.toFixed(1));
 return <div class="bp-stage is-learning">
  <Readout items={[['Error',error.toFixed(2)],['Right',`${right} / ${ROWS}`],['Sweeps',whole(now.sweeps)]]}/>
  <BackpropNet net={now.net} row={row} onLight={light=>{setRow(flip(row,light));setTried(true);}}/>
  <div class="bp-side">
   {phase!=='learned'&&<div class="bp-row">
    {phase==='stuck'?<button type="button" class="game-btn is-primary" onClick={()=>start(freshNet())}>New random start</button>
     :<button type="button" class="game-btn is-primary" ref={go} onClick={()=>setPhase(phase==='running'?'paused':'running')}>{phase==='running'?'Pause':phase==='paused'?'Carry on':'Go'}</button>}
    {phase==='stuck'?<button type="button" class="game-btn" onClick={()=>{setLimit(now.sweeps+PATIENCE);setPhase('running');}}>Keep waiting</button>
     :now.sweeps>0&&<button type="button" class="game-btn" onClick={()=>start(freshNet())}>New random start</button>}
   </div>}
   {phase!=='learned'&&<div class="bp-speeds" role="group" aria-label="Speed">{speeds.map(({label},i)=><button type="button" key={label} class="game-btn" aria-pressed={speed===i} onClick={()=>setSpeed(i)}>{label}</button>)}</div>}
   <p class="bp-line" role="status">{line}</p>
   {phase==='stuck'&&<p>We ran 1,000 random starts with the paper’s settings. 643 learned the job within 5,000 sweeps. Nearly all the others were sitting right here, on almost flat ground. Most of them got away later, within 20,000. The paper shows one run that worked and does not say how many did not.</p>}
   <Curve run={now} past={past} hand={hand}/>
   {phase==='learned'&&<section class="bp-found">
    <h2 ref={found} tabIndex={-1}>What the top unit taught itself</h2>
    <ul>{pairs(now.net).map(([a,b],i)=><li key={i}><span>{`Lights ${i+1} and ${6-i}`}</span><b dir="ltr"><i class={a<0?'is-minus':'is-plus'}>{signed(a)}</i><i class={b<0?'is-minus':'is-plus'}>{signed(b)}</i></b></li>)}</ul>
    <p>Mirrored lights get equal and opposite weights. In a mirror row every pair cancels, both hidden units stay off, and the answer is yes. The paper reported the same pattern.</p>
    <p>{isDoubling(now.net)?`The three pairs have sizes ${sizes.join(':')}, the 1:2:4 the paper describes. No mix of them cancels by accident.`:`The three pairs have sizes ${sizes.join(':')}. The paper’s run found 1:2:4. This one is a different answer that also works, because no mix of the three cancels by accident.`}</p>
    <p class="bp-line" role="status">{!tried?'Now try to fool it. Tap any light in the drawing.':yes?mirror?'It says yes, and this is a mirror.':'It says yes, but this is not a mirror.':mirror?'It says no, but this is a mirror.':'It says no, and this is not a mirror.'}</p>
    <div class="bp-row"><button type="button" class="game-btn is-primary" onClick={()=>onDone(best!.sweeps,best!.error)}>See my result</button>
    <button type="button" class="game-btn" onClick={()=>start(randomNet(seeded(STUCK_SEED)))}>Watch a start that gets stuck</button><button type="button" class="game-btn" onClick={()=>start(freshNet())}>New random start</button></div>
   </section>}
   {phase!=='learned'&&best&&<button type="button" class="game-btn" onClick={()=>onDone(best.sweeps,best.error)}>See my result</button>}
   {tally.starts>1&&<p class="bp-small">{`Starts so far: ${tally.starts}. Learned: ${tally.learned}.`}</p>}
   <RowMap net={now.net} row={row}/>
  </div>
  <Legend/>
 </div>;
}

const goals=['Teach it to spot mirror rows, by hand.','Find the connection most to blame.','Let it learn from its own mistakes.'];
export default function BackpropToy(){
 const root=useRef<HTMLDivElement>(null),active=useGameActive(root);
 const [act,setAct]=useState(0);
 const [moves,setMoves]=useState(0);
 const [hand,setHand]=useState<Hand>({start:0,lowest:0,moves:0});
 const [blame,setBlame]=useState({round:0,points:0});
 const [status,setStatus]=useState('');
 const [end,setEnd]=useState({sweeps:0,error:0});
 const played=useRef(false);
 usePart(root,`${act}-${blame.round}`);
 const touch=()=>{if(!played.current){played.current=true;markPlayed(slug);}};
 const {points}=blame,tale=handStory(hand),sweeps=whole(end.sweeps),last=end.error.toFixed(2);
 const result:GameResult={slug,headline:`I traced a network’s mistakes for ${points} of ${MAX_POINTS} points.`,detail:tale==='better'?`By hand you got the error down to ${hand.lowest.toFixed(2)}. Backpropagation took it to ${last} in ${sweeps} sweeps, moving all 17 numbers at once.`:tale==='worse'?`By hand you could not get the error below ${hand.start.toFixed(2)}. Backpropagation took it to ${last} in ${sweeps} sweeps, moving all 17 numbers at once.`:`You left the numbers alone, at an error of ${hand.start.toFixed(2)}. Backpropagation took it to ${last} in ${sweeps} sweeps, moving all 17 numbers at once.`,idea:'The 1986 paper showed that hidden units could teach themselves useful patterns this way.',score:{value:points,max:MAX_POINTS,label:'Points'},stars:blameStars(points),shareText:`I tried to train the 1986 backpropagation network by hand, then traced its mistakes: ${points}/${MAX_POINTS} points.`};
 const replay=()=>{setAct(0);setMoves(0);setBlame({round:0,points:0});requestAnimationFrame(()=>root.current?.querySelector<HTMLElement>('.bp-grab')?.focus({preventScroll:true}));};
 return <div class="bp-game" ref={root}>
  <GoalBar goal={act<3?goals[act]!:'All three acts played.'} status={act===0?`Act 1 of 3 · move ${moves} of ${MOVES}`:act===1?`Act 2 of 3 · mistake ${blame.round+1} of ${blameRounds.length}`:act===2?`Act 3 of 3 · ${status}`:'Finished.'}/>
  {act===0&&<ByHand touch={touch} onMove={setMoves} onDone={hand=>{touch();setHand(hand);setAct(1);}}/>}
  {act===1&&<Blame hand={hand} onPoints={(round,points)=>setBlame({round,points})} onDone={points=>{setBlame({round:2,points});setAct(2);}}/>}
  {act===2&&<Learn hand={hand} active={active} onStatus={setStatus} onDone={(sweeps,error)=>{setEnd({sweeps,error});setAct(3);}}/>}
  {act===3&&<ResultCard result={result} onReplay={replay}/>}
  <p class="toy-note">The paper’s own network and learning rule, computed in your browser. The three mistakes and the stopping point are ours.</p>
 </div>;
}
