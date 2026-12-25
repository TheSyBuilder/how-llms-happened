import '../../i18n/preact';
import '../../styles/games/clip.css';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {useGameActive} from '../game/useGameActive';
import {usePart} from '../game/usePart';
import {reducedMotion,usePlayed} from '../later/played';
import {captionOf,dot,drawPicture,embedCaption,embedPicture,examine,fills,flatten,labels,makeProbe,N,newTrainer,PIXELS,rank,readProperties,shapes,STEPS,trainStep,TRIALS,type Exam,type Property,type Trainer} from './engine';
import {clipStars,FEW_FLIPS,FLIPS,foolPoints,LEARNED,learnedLast,makeGame,MAX_SCORE,named,PAIRS,pickTarget,scoreMarks} from './game';

// The first game is the same for everyone; Play again moves to the next seed.
const FIRST_SEED=3,five=[0,1,2,3,4];
// Reduced motion shows only these steps, each held for a moment.
const SNAPSHOTS=[100,300,STEPS];
const speeds=[{name:'Slow',rate:60},{name:'Normal',rate:240},{name:'Fast',rate:1200}] as const;
const properties:{id:Property;name:string}[]=[{id:'fill',name:'Pattern'},{id:'size',name:'Size'},{id:'shape',name:'Shape'}];
const percent=(v:number)=>`${Math.round(v*100)}%`;
/** Small shares keep a decimal, so a caption that starts to gain is visible. */
const fine=(v:number)=>v>=.0995?percent(v):`${(v*100).toFixed(1)}%`;
const plain=(caption:string)=>caption.replace(/^a /,'');
type Stage='mark'|'marked'|'train'|'guess'|'tested'|'fool';
type View={grid:number[][];xy:[number,number][];read:Record<Property,number>;crossed:Partial<Record<Property,number>>;step:number;loss:number|null};

function Picture({x,label}:{x:Float32Array;label?:string}){
 let d='';for(let i=0;i<PIXELS;i++)if(x[i])d+=`M${i%N} ${Math.floor(i/N)}h1v1h-1z`;
 return <svg class="clip-pic" viewBox={`-1 -1 ${N+2} ${N+2}`} {...(label?{role:'img','aria-label':label}:{'aria-hidden':true})}><path d={d} shape-rendering="crispEdges"/></svg>;
}
/** Two arrows: heads together for pull, heads apart for push. */
const Arrows=({pull}:{pull:boolean})=><svg class={`clip-arrows ${pull?'is-pull':'is-push'}`} viewBox="0 0 40 20" aria-hidden="true"><path d={pull?'M2 10H16M10 4L16 10L10 16M38 10H24M30 4L24 10L30 16':'M16 10H3M9 5L3 10L9 15M24 10H37M31 5L37 10L31 15'}/></svg>;
const CaptionWords=({text}:{text:string})=><>{plain(text).split(' ').map(w=><span>{w}</span>)}</>;

/** Round 1. Rows are pictures, columns are captions in `order`. */
function PairGrid({pictures,captions,order,marks,done,onToggle}:{pictures:Float32Array[];captions:string[];order:number[];marks:ReadonlySet<string>;done:boolean;onToggle:(key:string)=>void}){
 return <div class="clip-grid" role="group" aria-label="Pictures down the side, captions along the top">
  <span class="clip-corner"/>
  {order.map(c=><span class="clip-cap"><CaptionWords text={captions[c]!}/></span>)}
  {pictures.map((x,p)=><>
   <Picture x={x} label={`Picture ${p+1}: ${captions[p]}`}/>
   {order.map(c=>{const key=`${p}:${c}`,on=marks.has(key),pair=p===c;
    return <button type="button" class={`clip-cell${done?pair?on?' is-pair':' is-missed':on?' is-wrong':' is-apart':''}`} aria-pressed={on} disabled={done} onClick={()=>onToggle(key)}
     aria-label={done?`Picture ${p+1}, “${captions[c]}”: ${pair?'pulled together':'pushed apart'}${on===pair?'':pair?', you missed it':', you marked it'}`:`Picture ${p+1} with “${captions[c]}”`}>
     {done?<><Arrows pull={pair}/>{on&&<b aria-hidden="true">{pair?'✓':'✗'}</b>}</>:on&&<Arrows pull/>}
    </button>;})}
  </>)}
 </div>;
}
/** The similarity table: a filled square grows with similarity, a hollow one with opposition. */
function HeatGrid({pictures,captions,grid}:{pictures:Float32Array[];captions:string[];grid:number[][]}){
 const right=five.filter(p=>grid[p]!.indexOf(Math.max(...grid[p]!))===p).length;
 return <figure class="clip-figure">
  <div class="clip-grid is-heat" role="img" aria-label={`Similarity of ${PAIRS} pictures and ${PAIRS} captions. The matching caption scores highest for ${right} of ${PAIRS} pictures.`}>
   <span class="clip-corner"/>
   {captions.map((c,i)=><span class="clip-cap"><i>{i+1}</i><CaptionWords text={c}/></span>)}
   {pictures.map((x,p)=><><span class="clip-row"><Picture x={x}/><i>{p+1}</i></span>{captions.map((_,c)=>{const v=grid[p]![c]!;return <span class={`clip-cell${p===c?' is-diagonal':''}`}><i class={v<0?'is-negative':''} style={`--v:${Math.sqrt(Math.min(1,Math.abs(v))).toFixed(3)}`}/></span>;})}</>)}
  </div>
  <figcaption>{`Best match is its own caption: ${right} of ${PAIRS}`}</figcaption>
 </figure>;
}
/** Both kinds of point on one flat map. Squares are pictures, circles are captions, a line joins each pair. */
function SharedMap({pictures,xy}:{pictures:Float32Array[];xy:[number,number][]}){
 const reach=Math.max(.05,...xy.map(([x,y])=>Math.max(Math.abs(x)/1.2,Math.abs(y)))),at=(i:number)=>[170+xy[i]![0]/reach*118,120+xy[i]![1]/reach*92] as const;
 return <figure class="clip-figure">
  <svg class="clip-map" viewBox="0 0 340 240" role="img" aria-label="Map of the shared space. A line joins each picture to its caption.">
   {five.map(i=>{const [a,b]=at(i),[c,d]=at(i+PAIRS);return <path class="clip-thread" d={`M${a} ${b}L${c} ${d}`}/>;})}
   {five.map(i=>{const [a,b]=at(i);return <g transform={`translate(${a-20} ${b-20})`}><rect width="40" height="40" rx="4" class="clip-tile"/><svg x="4" y="4" width="32" height="32" viewBox={`0 0 ${N} ${N}`}><path class="clip-ink" shape-rendering="crispEdges" d={[...pictures[i]!].map((v,k)=>v?`M${k%N} ${Math.floor(k/N)}h1v1h-1z`:'').join('')}/></svg></g>;})}
   {five.map(i=>{const [a,b]=at(i+PAIRS);return <g><circle cx={a} cy={b} r="11" class="clip-word"/><text x={a} y={b+4.5} text-anchor="middle">{i+1}</text></g>;})}
  </svg>
  <figcaption>Squares are pictures. Numbers are captions.</figcaption>
 </figure>;
}

/** The pixel page. Drag or use the arrow keys and Space; the captions re-rank after every change. */
function Easel({trainer,target,blank,onBlank,onFooled}:{trainer:Trainer;target:{x:Float32Array;text:string};blank:boolean;onBlank:(blank:boolean)=>void;onFooled:(flips:number)=>void}){
 const [x,setX]=useState(target.x),[at,setAt]=useState(N*(N/2)+N/2),[focused,setFocused]=useState(false);
 const ink=useRef<number|null>(null),page=useRef<SVGSVGElement>(null);
 const flips=x.reduce((n,v,i)=>n+(v===target.x[i]?0:1),0),left=FLIPS-flips,empty=!x.some(v=>v>0);
 const ranked=useMemo(()=>rank(trainer,x),[x]),top=ranked[0]!;
 useEffect(()=>{if(!blank&&flips>0&&top.text!==target.text)onFooled(flips);},[x,blank]);
 const paint=(i:number,value:number)=>setX(old=>{
  if(old[i]===value)return old;
  if(!blank&&value!==target.x[i]&&old.reduce((n,v,k)=>n+(v===target.x[k]?0:1),0)>=FLIPS)return old;
  const next=old.slice();next[i]=value;return next;
 });
 const cell=(e:PointerEvent)=>{const r=page.current!.getBoundingClientRect(),c=Math.floor((e.clientX-r.left)/r.width*N),w=Math.floor((e.clientY-r.top)/r.height*N);return c<0||w<0||c>=N||w>=N?-1:w*N+c;};
 const down=(e:PointerEvent)=>{const i=cell(e);if(i<0)return;page.current!.setPointerCapture(e.pointerId);ink.current=1-x[i]!;setAt(i);setFocused(false);paint(i,ink.current);};
 const move=(e:PointerEvent)=>{if(ink.current===null)return;const i=cell(e);if(i>=0){setAt(i);paint(i,ink.current);}};
 const key=(e:KeyboardEvent)=>{
  if(e.key!=='Tab')setFocused(true);
  if(e.key===' '||e.key==='Enter'){e.preventDefault();paint(at,1-x[at]!);return;}
  const step=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-N,ArrowDown:N} as Record<string,number>)[e.key];if(!step)return;
  e.preventDefault();const next=at+step;if(next<0||next>=PIXELS||(Math.abs(step)===1&&Math.floor(next/N)!==Math.floor(at/N)))return;setAt(next);
 };
 const swap=(next:boolean)=>{onBlank(next);setX(next?new Float32Array(PIXELS):target.x);};
 return <div class="clip-pair is-easel">
  <div>
   <svg ref={page} class="clip-page" viewBox={`0 0 ${N} ${N}`} dir="ltr" tabIndex={0} role="application" aria-label={`Drawing page, ${N} by ${N}. Arrow keys move, Space flips a pixel.`}
    onPointerDown={down} onPointerMove={move} onPointerUp={()=>{ink.current=null;}} onPointerCancel={()=>{ink.current=null;}} onKeyDown={key} onFocus={()=>setFocused(page.current!.matches(':focus-visible'))} onBlur={()=>setFocused(false)}>
    <path class="clip-lines" d={five.concat(5,6,7,8,9,10,11,12,13,14).map(k=>`M${k+1} 0V${N}M0 ${k+1}H${N}`).join('')}/>
    {[...x].map((v,i)=>v?<rect x={i%N+.03} y={Math.floor(i/N)+.03} width=".94" height=".94"/>:null)}
    {!blank&&[...x].map((v,i)=>v===target.x[i]?null:<circle cx={i%N+.5} cy={Math.floor(i/N)+.5} r=".26" class={v?'is-added':'is-erased'}/>)}
    {focused&&<rect class="clip-cursor" x={at%N} y={Math.floor(at/N)} width="1" height="1"/>}
   </svg>
   <span class="screen-reader-only" aria-live="polite">{focused?`Row ${Math.floor(at/N)+1}, column ${at%N+1}: ${x[at]?'ink':'empty'}`:''}</span>
   <div class="clip-actions"><button type="button" class="game-btn" onClick={()=>swap(false)}>{blank?'Back to the picture':'Undo my flips'}</button><button type="button" class="game-btn" onClick={()=>swap(true)}>{blank?'Clear the page':'Blank page'}</button></div>
  </div>
  <div class="clip-says">
   <p role="status">{empty?'Draw something.':<>It says <strong>{plain(top.text)}</strong></>}</p>
   {!blank&&<p class="clip-flips">{`${flips} of ${FLIPS} pixels flipped${left===0?'. Put one back to try another.':''}`}</p>}
   {!empty&&<ol>{ranked.slice(0,5).map(r=><li class={!blank&&r.text===target.text?'is-target':''}><span>{plain(r.text)}</span><span class="clip-track"><i style={`--v:${r.share.toFixed(3)}`}/></span><b>{fine(r.share)}</b></li>)}</ol>}
  </div>
 </div>;
}
const unseenLine=(exam:Exam[])=>{const sum=(held:boolean)=>{const list=exam.filter(e=>e.held===held);return percent(list.reduce((a,e)=>a+e.right,0)/(list.length*TRIALS));};
 const missed=exam.filter(e=>e.held&&e.mostly!==e.text),samePattern=missed.length>0&&missed.every(e=>labels.find(l=>l.text===e.mostly)!.fill===e.fill);
 return `New pictures of the combinations it trained on: ${sum(false)} right. Of the four it never saw: ${sum(true)}. Blind guessing: ${percent(1/labels.length)}.${samePattern?' When it slips, it keeps the pattern and changes the shape.':''}`;};

export default function ClipGame(){
 const touch=usePlayed('clip');
 const [seed,setSeed]=useState(FIRST_SEED),game=useMemo(()=>makeGame(seed),[seed]),captions=useMemo(()=>game.pairs.map(captionOf),[game]);
 const [stage,setStage]=useState<Stage>('mark'),[score,setScore]=useState(0),[result,setResult]=useState<GameResult|null>(null);
 const [marks,setMarks]=useState<ReadonlySet<string>>(new Set()),[markPoints,setMarkPoints]=useState(0);
 const [last,setLast]=useState<Property|null>(null),[running,setRunning]=useState(false),[speed,setSpeed]=useState(1),[view,setView]=useState<View|null>(null);
 const [guesses,setGuesses]=useState<Record<string,boolean>>({}),[exam,setExam]=useState<Exam[]|null>(null);
 const trainer=useRef<Trainer|null>(null),probe=useRef<ReturnType<typeof makeProbe>>([]),axes=useRef<Float32Array[]|undefined>(undefined),crossed=useRef<View['crossed']>({}),reading=useRef<View['read']>({fill:0,size:0,shape:0});
 const root=useRef<HTMLDivElement>(null),heading=useRef<HTMLHeadingElement>(null),active=useGameActive(root),moved=useRef(false);
 const [target,setTarget]=useState<{x:Float32Array;text:string}|null>(null),[best,setBest]=useState<number|null>(null),[blank,setBlank]=useState(false);

 const look=(loss:number|null):View=>{
  const t=trainer.current!,p=game.pictures.map(x=>embedPicture(t,x)),c=captions.map(text=>embedCaption(t,text)),flat=flatten([...p,...c],axes.current);
  axes.current=flat.axes;
  return {grid:p.map(u=>c.map(v=>dot(u,v))),xy:flat.xy,read:reading.current,crossed:{...crossed.current},step:t.step,loss};
 };
 const check=()=>{const t=trainer.current!;reading.current=readProperties(t,probe.current);for(const {id} of properties)if(reading.current[id]>=LEARNED)crossed.current[id]??=t.step;};
 const go=(next:Stage)=>{moved.current=true;setStage(next);};
 // The button that was pressed is gone after each step, so focus moves to the new heading.
 const toTop=()=>heading.current?.scrollIntoView({block:'start',behavior:reducedMotion()?'auto':'smooth'});
 const round=stage==='mark'||stage==='marked'?1:stage==='train'?2:3,seen=useRef(round);
 usePart(root,round);
 useLayoutEffect(()=>{
  const newRound=seen.current!==round;seen.current=round;
  if(!moved.current||result)return;
  heading.current?.focus({preventScroll:true});const top=heading.current?.getBoundingClientRect().top??0;
  if(!newRound&&(top<0||top>innerHeight*.4))toTop();
 },[stage]);

 // Round 1
 const toggle=(key:string)=>{touch();setMarks(old=>{const next=new Set(old);if(!next.delete(key))next.add(key);return next;});};
 const lockMarks=()=>{touch();const points=scoreMarks(marks);setMarkPoints(points);setScore(points);go('marked');};
 const openTraining=()=>{
  trainer.current=newTrainer(seed,game.held);probe.current=makeProbe(game.held,game.rand);axes.current=undefined;crossed.current={};
  reading.current=readProperties(trainer.current,probe.current);setView(look(null));go('train');
 };
 // Round 2: real training, a few steps per frame. A frame stops early on a slow phone, so the page keeps responding.
 const finished=view?.step===STEPS;
 useEffect(()=>{
  if(!running||!active)return undefined;
  const still=reducedMotion(),rate=still?1200:speeds[speed]!.rate;let frame=0,owed=0,before=performance.now();
  const turn=(now:number)=>{
   const t=trainer.current!;owed=Math.min(owed+(now-before)*rate/1000,rate/10);before=now;
   const until=performance.now()+24;let loss=-1,snap=false;
   while(owed>=1&&t.step<STEPS&&performance.now()<until){loss=trainStep(t);owed--;if(t.step%25===0)check();if(SNAPSHOTS.includes(t.step)){snap=true;if(still){owed=-rate*.6;break;}}}
   if(loss>=0&&(!still||snap))setView(look(loss));
   if(t.step<STEPS)frame=requestAnimationFrame(turn);
   else{setRunning(false);setScore(markPoints+(last&&learnedLast(crossed.current).includes(last)?1:0));}
  };
  frame=requestAnimationFrame(turn);
  return ()=>cancelAnimationFrame(frame);
 },[running,active,speed]);
 const slowest=finished?learnedLast(view!.crossed):[];

 // Round 3
 const heldLabels=labels.filter(l=>game.held.some(h=>h.shape===l.shape&&h.fill===l.fill));
 const samples=useMemo(()=>{const t=makeGame(seed+1000);return labels.map(l=>drawPicture({...l,size:1},t.rand));},[seed]);
 const test=()=>{
  const all=examine(trainer.current!,game.held,game.rand);setExam(all);
  setScore(s=>s+all.filter(e=>e.held&&guesses[e.text]===named(e.right,TRIALS)).length);go('tested');
 };
 const openFool=()=>{setTarget(pickTarget(trainer.current!,game.held,game.rand));setBest(null);setBlank(false);go('fool');};
 const finish=()=>{
  const total=score+foolPoints(best),unseen=exam!.filter(e=>e.held).reduce((a,e)=>a+e.right,0),count=4*TRIALS;
  setScore(total);
  setResult({slug:'clip',stars:clipStars(total),score:{value:total,max:MAX_SCORE,label:'Score'},
   headline:`I scored ${total} of ${MAX_SCORE} teaching pictures to meet words.`,
   detail:`${best===null?`You scored ${markPoints} of ${PAIRS} on matching the pairs.`:best===1?'You fooled it with 1 pixel.':`You fooled it with ${best} pixels.`} On combinations it had never seen, the model named ${unseen} of ${count} pictures right. Blind guessing among 16 captions would get about ${count/16}. The 2021 CLIP paper did this with 400 million pictures and captions, and its model could then sort pictures into categories nobody had trained it on.`,
   shareText:`I trained a tiny CLIP in my browser and scored ${total} of ${MAX_SCORE} predicting what it could name. It got ${unseen} of ${count} pictures right on combinations it had never seen.`});
 };
 const replay=()=>{
  moved.current=false;setSeed(s=>s+1);setStage('mark');setScore(0);setResult(null);setMarks(new Set());setMarkPoints(0);setLast(null);setRunning(false);setView(null);setGuesses({});setExam(null);setTarget(null);setBest(null);trainer.current=null;
 };
 const title=(text:string)=><h2 class="clip-title" tabIndex={-1} ref={heading}>{text}</h2>;
 return <div class="clip-game" ref={root}>
  <GoalBar goal="Predict what a tiny CLIP will learn, then fool it." status={result?'Done':`Round ${round} / 3`} score={{value:score,max:MAX_SCORE,label:'Score'}}/>
  {result?<ResultCard result={result} onReplay={replay}/>:<>
   {stage==='mark'&&<>
    {title('Which cells should training pull together?')}
    <p class="clip-lead">Each cell is one picture with one caption. Training makes some of these pairs more alike and pushes the rest apart. Mark the ones to pull together. A wrong mark costs a point.</p>
    <PairGrid pictures={game.pictures} captions={captions} order={game.order} marks={marks} done={false} onToggle={toggle}/>
    <div class="clip-actions"><button type="button" class="game-btn is-primary" disabled={marks.size===0} onClick={lockMarks}>Lock in my marks</button><span role="status">{`${marks.size} marked`}</span></div>
   </>}
   {stage==='marked'&&<>
    {title(markPoints===PAIRS?'All five. That is the whole lesson plan.':`${markPoints} of ${PAIRS}. Training pulls five cells together and pushes twenty apart.`)}
    <p class="clip-lead">Only a picture’s own caption counts. Near misses, like the right shape in the wrong size, get pushed too. Nobody tells the model what a circle is.</p>
    <PairGrid pictures={game.pictures} captions={captions} order={game.order} marks={marks} done onToggle={toggle}/>
    <div class="clip-actions"><button type="button" class="game-btn is-primary" onClick={openTraining}>Show the untrained model</button></div>
   </>}
   {stage==='train'&&view&&<>
    {title(finished?`${slowest.includes(last!)?'Yes. ':''}${properties.find(p=>slowest.includes(p.id))!.name} came last.`:view.step===0?'Before training: noise. Which will it learn last?':'Pulling pairs together')}
    <p class="clip-lead">{finished?slowest.includes('shape')?'A pattern shows in any small patch, and size is how far the ink spreads. Shape needs the whole outline.':'The bars show how much of each it reads right.':view.step===0?'Each pair is now lined up on the diagonal. Bigger squares mean more alike, hollow ones mean opposed.':'Watch the diagonal fill and the pairs meet.'}</p>
    <div class="clip-pick" role="group" aria-label="Which will it learn last?">{properties.map(p=>{const v=view.read[p.id],step=view.crossed[p.id];
     return <button type="button" class={finished?slowest.includes(p.id)?'is-right':last===p.id?'is-wrong':'':''} aria-pressed={last===p.id} disabled={view.step>0||running} onClick={()=>{touch();setLast(p.id);}}>
      <strong>{p.name}</strong><span class="clip-track"><i style={`--v:${v.toFixed(3)}`}/></span><small>{step!==undefined&&view.step>0?`${percent(LEARNED)} at step ${step}`:`${percent(v)} read right`}</small>
     </button>;})}</div>
    <div class="clip-actions">
     {finished?<button type="button" class="game-btn is-primary" onClick={()=>go('guess')}>Next: never seen</button>:<>
      <button type="button" class="game-btn is-primary" disabled={!last} onClick={()=>{if(!running&&innerWidth<760)toTop();setRunning(!running);}}>{running?'Pause':view.step?'Resume':'Train'}</button>
      <span class="clip-speeds" role="group" aria-label="Training speed">{speeds.map((s,i)=><button type="button" class="game-btn" aria-pressed={speed===i} onClick={()=>setSpeed(i)}>{s.name}</button>)}</span></>}
     <span class="clip-step">{view.loss===null?'Pick one, then train.':`Step ${view.step} / ${STEPS} · error ${view.loss.toFixed(2)}`}</span>
    </div>
    <div class="clip-pair"><HeatGrid pictures={game.pictures} captions={captions} grid={view.grid}/><SharedMap pictures={game.pictures} xy={view.xy}/></div>
   </>}
   {(stage==='guess'||stage==='tested')&&<>
    {title(stage==='guess'?'Four combinations were never shown. Which will it name?':`You called ${exam!.filter(e=>e.held&&guesses[e.text]===named(e.right,TRIALS)).length} of 4.`)}
    <p class="clip-lead">{stage==='guess'?`It has seen every word and every shape, just not these four together. It gets ${TRIALS} new pictures of each and must pick from all 16 captions. More than half right counts as named.`:unseenLine(exam!)}</p>
    <div class="clip-pair is-exam">
     <div class="clip-table" role="group" aria-label={stage==='guess'?'All 16 combinations. Dashed cells were never shown in training.':'Share of new pictures named right for all 16 combinations'}>
      {fills.map((f,fill)=>shapes.map((s,shape)=>{const i=labels.findIndex(l=>l.shape===shape&&l.fill===fill),held=heldLabels.includes(labels[i]!),e=exam?.[i];
       return <span class={`clip-combo${held?' is-held':''}`}><Picture x={samples[i]!} label={`${f} ${s}${held?', never shown':''}`}/>{e?<span class="clip-share"><span class="clip-track"><i style={`--v:${(e.right/TRIALS).toFixed(3)}`}/></span><b>{percent(e.right/TRIALS)}</b></span>:<small>{held?'never shown':''}</small>}</span>;}))}
     </div>
     <ul class="clip-guesses">{heldLabels.map(l=>{const i=labels.indexOf(l),e=exam?.[i],guess=guesses[l.text],ok=e&&named(e.right,TRIALS);
      return <li><Picture x={samples[i]!}/><strong>{plain(l.text)}</strong>
       {e?<span class={`clip-verdict ${guess===ok?'is-good':'is-bad'}`}><b>{guess===ok?'✓ Called it':'✗ Not this one'}</b><span>{`Named right ${e.right} of ${TRIALS}.`}{ok?'':e.mostly===l.text?' Not enough.':` It mostly said “${plain(e.mostly)}”.`}</span></span>
        :<span class="clip-yesno" role="group" aria-label={plain(l.text)}><button type="button" class="game-btn" aria-pressed={guess===true} onClick={()=>{setGuesses(g=>({...g,[l.text]:true}));}}>Names it</button><button type="button" class="game-btn" aria-pressed={guess===false} onClick={()=>{setGuesses(g=>({...g,[l.text]:false}));}}>Misses it</button></span>}
      </li>;})}</ul>
    </div>
    <div class="clip-actions">{stage==='guess'?<button type="button" class="game-btn is-primary" disabled={heldLabels.some(l=>guesses[l.text]===undefined)} onClick={test}>Test it</button>:<button type="button" class="game-btn is-primary" onClick={openFool}>Now try to fool it</button>}</div>
   </>}
   {stage==='fool'&&target&&<>
    {title(blank?'Draw anything. What does it see?':best===null?`Make it stop seeing “${plain(target.text)}”.`:`Fooled with ${best} ${best===1?'pixel':'pixels'}.`)}
    <p class="clip-lead">{blank?`It can only answer with one of its ${labels.length} captions, whatever you draw. CLIP has the same limit: it picks from the list you give it.`:best===null?`Flip up to ${FLIPS} pixels. Using ${FEW_FLIPS} or fewer earns 2 points, more earns 1. The bars show which caption is gaining.`:best<=FEW_FLIPS?'You still see the same thing. The model does not. Keep drawing, or finish.':`That is 1 point. Do it with ${FEW_FLIPS} or fewer for 2.`}</p>
    <Easel trainer={trainer.current!} target={target} blank={blank} onBlank={setBlank} onFooled={n=>setBest(b=>b===null?n:Math.min(b,n))}/>
    <div class="clip-actions"><button type="button" class={`game-btn${best===null?'':' is-primary'}`} onClick={finish}>See my score</button></div>
   </>}
  </>}
  <p class="toy-note">{`Trained for real in your browser on ${N} × ${N} drawings and 11 words. CLIP used photos, a far larger image network, a Transformer for the text, batches of 32,768 pairs and 400 million pairs in all.`}</p>
 </div>;
}
