import '../../i18n/preact';
import '../../styles/games/features.css';
import type {ComponentChildren,RefObject} from 'preact';
import {useEffect,useMemo,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {useGameActive} from '../game/useGameActive';
import {usePart} from '../game/usePart';
import {reducedMotion,starsFor,usePlayed} from './played';
import {CALL,CUTOFF,IDEAS,ISOLATED,RARE,PACK,PIN,SEEDS,STEPS,callPoints,clamp,degrees,farthest,foundIdeas,judge,keptIdeas,length,lossOfNothing,makeExamples,newDictionary,newPacker,numberShares,packFault,packPoints,pinPoints,probeFires,probeShares,read,readBack,strongest,trainDictionary,trainPacker,type Dictionary,type Entry,type Examples,type Fault,type Packer,type Reading,type Shares} from './features-model';

type Arrows=number[];
type Stage='pack'|'trained'|'untangle'|'dictionary'|'clamp'|'clamped';
// Every start the tests have checked. Replaying walks through them.
const STARTS=[1,7,13,19];
const LONGEST=1.3,CENTRE=.2,START:[number,number][]=[[20,.8],[50,.8],[80,.8],[110,.8],[140,.8]];
const polar=(angle:number,size:number):[number,number]=>[Math.cos(angle*Math.PI/180)*size,Math.sin(angle*Math.PI/180)*size];
const start=():Arrows=>START.flatMap(([a,r])=>polar(a,r));
const names=(list:number[])=>{const words=list.map(i=>IDEAS[i]!.name);return words.length<2?words[0]??'nothing':`${words.slice(0,-1).join(', ')} and ${words.at(-1)}`;};
const percent=(v:number)=>`${Math.round(v*100)}%`;

function Badge({i}:{i:number}){return <b class={`feat-badge idea-${i}`} aria-hidden="true" translate={false}>{IDEAS[i]!.letter}</b>;}
// The plane is the two stored numbers. One unit is 100 px of the viewBox; y points up.
function Plane({label,children,half=150,axes=true,svgRef=null,...rest}:{label:string;svgRef?:RefObject<SVGSVGElement>|null;children:ComponentChildren;half?:number;axes?:boolean;[key:string]:unknown}){
 return <svg ref={svgRef} class="feat-plane" viewBox={`${-half} ${-half} ${2*half} ${2*half}`} role="group" aria-label={label} {...rest}>
  <circle r="100" class="feat-ring"/><path d={`M${-half} 0H${half}M0 ${-half}V${half}`} class="feat-axis"/>
  {axes&&<><text x={half-7} y={half-8} text-anchor="end" class="feat-axis-name">number 1 →</text><text x={7-half} y={16-half} class="feat-axis-name">number 2 ↑</text></>}
  {children}
 </svg>;
}
// A sum past the frame is drawn on its edge.
const edge=(v:number)=>Math.max(-146,Math.min(146,v*100));
const at=(x:number,y:number)=>`${(x*100).toFixed(1)} ${(-y*100).toFixed(1)}`;
function Arrow({i,x,y,zoom=1,big=false,faint=false}:{i:number;x:number;y:number;zoom?:number;big?:boolean;faint?:boolean}){
 const r=(big?23:15)*zoom,size=Math.hypot(x,y),inner=Math.max(0,1-r/100/size);
 return <g class={`feat-arrow idea-${i}${faint?' is-faint':''}`}><path d={`M0 0L${at(x*inner,y*inner)}`}/><circle cx={x*100} cy={-y*100} r={r}/><text x={x*100} y={-y*100} dy=".35em" text-anchor="middle" font-size={r*1.25}>{IDEAS[i]!.letter}</text></g>;
}
const describe=(arrows:ArrayLike<number>)=>{const kept=keptIdeas(arrows);return kept.length?kept.map(i=>`${IDEAS[i]!.name} ${degrees(arrows[2*i]!,arrows[2*i+1]!)}°`).join(', '):'Empty';};
function Fixed({arrows,label}:{arrows:ArrayLike<number>;label:string}){
 return <Plane label={`${label}: ${describe(arrows)}`} axes={false}>{IDEAS.map((_,i)=>length(arrows,i)>.05&&<Arrow i={i} x={arrows[2*i]!} y={arrows[2*i+1]!} big/>)}</Plane>;
}
function ShareBar({shares}:{shares:Shares}){
 const list=shares.share.map((v,i)=>({v,i})).filter(s=>s.v>=.03).sort((a,b)=>b.v-a.v);
 return <span class="feat-share" role="img" aria-label={list.map(s=>`${IDEAS[s.i]!.name} ${percent(s.v)}`).join(', ')||'Never fires'}>{list.map(s=><i class={`idea-${s.i}`} style={`flex-grow:${Math.round(s.v*100)}`}>{s.v>=.12?IDEAS[s.i]!.letter:''}</i>)}</span>;
}

// Runs `steps` a little per frame, so the shape can be watched forming; stops while paused or out of view.
function useTraining(run:(steps:number)=>void,active:boolean){
 const [step,setStep]=useState(0),[paused,setPaused]=useState(false),at=useRef(0),running=active&&!paused&&step<STEPS;
 useEffect(()=>{
  if(!running)return undefined;
  const snapshots=reducedMotion();let frame=0;
  const tick=()=>{
   const before=at.current;run(20);at.current+=20;
   if(!snapshots||at.current>=STEPS||Math.floor(at.current/1000)>Math.floor(before/1000))setStep(at.current);
   if(at.current<STEPS)frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(frame);
 },[running]);
 return {step,done:step>=STEPS,paused,toggle:()=>setPaused(p=>!p)};
}
function Progress({training,what}:{training:ReturnType<typeof useTraining>;what:string}){
 return <div class="feat-progress"><span class="game-meter"><span class="game-meter-label">{what} <b>{`Step ${training.step} of ${STEPS}`}</b></span><span class="game-meter-track"><span class="game-meter-fill" style={`--value:${training.step/STEPS}`}/></span></span>
  <button type="button" class="game-btn" disabled={training.done} onClick={training.toggle}>{training.paused?'Resume':'Pause'}</button></div>;
}

function Pack({arrows,setArrows,examples,onLock}:{arrows:Arrows;setArrows:(next:Arrows)=>void;examples:Examples;onLock:(reading:Reading)=>void}){
 const svg=useRef<SVGSVGElement>(null),[held,setHeld]=useState(-1),[row,setRow]=useState(0),memory=useRef(start());
 const reading=useMemo(()=>read(arrows,examples),[arrows,examples]),nothing=lossOfNothing(examples);
 const [lowest,setLowest]=useState(reading.loss);
 useEffect(()=>{setLowest(v=>Math.min(v,reading.loss));},[reading]);
 const place=(i:number,x:number,y:number)=>{
  const size=Math.hypot(x,y),fit=size>LONGEST?LONGEST/size:1,next=[...arrows];next[2*i]=x*fit;next[2*i+1]=y*fit;setArrows(next);
 };
 const leave=(i:number)=>{const next=[...arrows];if(length(arrows,i)>CENTRE){memory.current[2*i]=arrows[2*i]!;memory.current[2*i+1]=arrows[2*i+1]!;}next[2*i]=0;next[2*i+1]=0;setArrows(next);};
 const drag=(e:PointerEvent)=>{
  if(held<0)return;
  const box=svg.current!.getBoundingClientRect(),unit=box.width/3;
  place(held,(e.clientX-box.left-box.width/2)/unit,-(e.clientY-box.top-box.height/2)/unit);
 };
 const drop=()=>{if(held>=0&&length(arrows,held)<=CENTRE)leave(held);setHeld(-1);};
 const key=(i:number,e:KeyboardEvent)=>{
  const angle=Math.atan2(arrows[2*i+1]!,arrows[2*i]!)*180/Math.PI,size=length(arrows,i);
  const move:Record<string,[number,number]>={ArrowLeft:[5,0],ArrowRight:[-5,0],ArrowUp:[0,.05],ArrowDown:[0,-.05]},by=move[e.key];
  if(by){e.preventDefault();const [x,y]=polar(angle+by[0],Math.max(CENTRE+.05,size+by[1]));place(i,x,y);}
  else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();leave(i);}
 };
 const x=examples.rows[row%examples.rows.length]!;
 const h=IDEAS.reduce<[number,number]>((sum,_,i)=>[sum[0]+arrows[2*i]!*x[i]!,sum[1]+arrows[2*i+1]!*x[i]!],[0,0]);
 const out=readBack(arrows,reading.bias,h);let px=0,py=0;
 const trail=IDEAS.map((_,i)=>{px+=arrows[2*i]!*x[i]!;py+=arrows[2*i+1]!*x[i]!;return `L${at(px,py)}`;}).join('');
 return <div class="feat-pack is-packing">
  <div class="feat-stage-plane">
   <Plane label="The two stored numbers" svgRef={svg} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}>
    <circle r={CENTRE*100} class="feat-centre"/>
    {IDEAS.map((idea,i)=>length(arrows,i)>.02&&<g class={`feat-handle${held===i?' is-held':''}`} tabindex={0} role="slider" aria-label={idea.name} aria-valuemin={0} aria-valuemax={359} aria-valuenow={degrees(arrows[2*i]!,arrows[2*i+1]!)} aria-valuetext={`${degrees(arrows[2*i]!,arrows[2*i+1]!)} degrees, length ${length(arrows,i).toFixed(2)}`}
     onKeyDown={(e:KeyboardEvent)=>key(i,e)} onPointerDown={(e:PointerEvent)=>{e.preventDefault();(e.currentTarget as SVGGElement).focus({preventScroll:true});svg.current!.setPointerCapture(e.pointerId);setHeld(i);}}>
     <circle cx={arrows[2*i]!*100} cy={-arrows[2*i+1]!*100} r="24" class="feat-hit"/><Arrow i={i} x={arrows[2*i]!} y={arrows[2*i+1]!}/></g>)}
    <path d={`M0 0${trail}`} class="feat-trail"/><rect x={edge(h[0])-6} y={-edge(h[1])-6} width="12" height="12" class="feat-sum" transform={`rotate(45 ${edge(h[0])} ${-edge(h[1])})`}/>
   </Plane>
   <div class="feat-lock"><span class="game-meter"><span class="game-meter-label">Reading error, lower is better <b>{reading.loss.toFixed(3)}</b></span><span class="game-meter-track"><span class="game-meter-fill" style={`--value:${reading.loss/nothing}`}/></span></span>
    <button type="button" class="game-btn is-primary" onClick={()=>onLock(reading)}>Lock it in</button></div>
   <p class="feat-help">Drag a letter to aim its arrow. Longer means stored louder. Drop it in the middle to leave it out. <span class="feat-keys">With a keyboard, use the arrow keys and Delete.</span></p>
  </div>
  <div class="feat-panel">
   <p>Each idea is on in 1 of 12 examples. The arrows of the ideas that are on add up to one dot, and only the dot is stored: two numbers. To read an idea back, the model checks how far the dot lies along its arrow.</p>
   <p class="feat-help">{`Storing nothing scores ${nothing.toFixed(3)}. Your lowest so far is ${lowest.toFixed(3)}.`}</p>
   <div class="feat-rows" role="group" aria-label="Each idea, in one example and on average">
    <p class="feat-key"><span><i class="is-in"/>went in</span><span><i class="is-out"/>read back</span><span class="feat-key-end">readable</span></p>
    {IDEAS.map((idea,i)=>{const kept=length(arrows,i)>.02;return <div class={`feat-row idea-${i}${kept?'':' is-left'}`}>
     <Badge i={i}/><span class="feat-name">{idea.name}<small>{`counts ${idea.weight.toFixed(1)}`}</small></span>
     <span class="feat-track" role="img" aria-label={`In ${x[i]!.toFixed(1)}, read back ${out[i]!.toFixed(1)}`}><i class="is-out" style={`--value:${Math.min(1,out[i]!)}`}/><i class="is-in" style={`--value:${x[i]!}`}/></span>
     <b class="feat-pct">{percent(reading.readable[i]!)}</b>
     <button type="button" class="feat-toggle" aria-label={kept?`Leave out ${idea.name}`:`Put back ${idea.name}`} onClick={()=>kept?leave(i):place(i,memory.current[2*i]!,memory.current[2*i+1]!)}>{kept?'−':'+'}</button>
    </div>;})}
   </div>
   <div class="feat-actions"><button type="button" class="game-btn" onClick={()=>setRow(r=>r+1)}>Another example</button></div>
  </div>
 </div>;
}

type Outcome={arrows:number[];reading:Reading;points:number};
function faultText(fault:Fault):string{
 if(fault.kind==='missing')return `You left out ${names(fault.ideas)}. An idea with no arrow cannot be read back.`;
 if(fault.kind==='spacing')return `${IDEAS[fault.pair[0]]!.name} and ${IDEAS[fault.pair[1]]!.name} sit too close together. When one is on, the other is read back too.`;
 return fault.kind==='short'?fault.even?'Right shape, but your arrows are too short, so ideas are read back too weakly.':'Your arrows are too short, so ideas are read back too weakly.'
  :fault.even?'Right shape, but your arrows are too long, so ideas are read back too strongly.':'Your arrows are too long, so ideas are read back too strongly.';
}
function Trained({mine,myReading,examples,first,active,onDone,onNext}:{mine:Arrows;myReading:Reading;examples:Examples;first:number;active:boolean;onDone:(outcome:Outcome)=>void;onNext:()=>void}){
 // Six runs from different random starts, because some get stuck with an idea left out. The best one counts.
 const runs=useMemo(()=>Array.from({length:SEEDS},(_,k)=>newPacker(first+k,RARE)),[]);
 const training=useTraining(steps=>runs.forEach((run:Packer)=>trainPacker(run,steps)),active);
 const outcome=useMemo<Outcome|null>(()=>{
  if(!training.done)return null;
  const readings=runs.map(run=>read(run.values,examples)),best=readings.reduce((b,r,k)=>r.loss<readings[b]!.loss?k:b,0);
  return {arrows:Array.from(runs[best]!.values.slice(0,2*IDEAS.length)),reading:readings[best]!,points:packPoints(myReading.loss,readings[best]!.loss,keptIdeas(mine).length)};
 },[training.done]);
 useEffect(()=>{if(outcome)onDone(outcome);},[outcome]);
 return <div class="feat-trained">
  <Progress training={training} what="Training from six random starts"/>
  <div class="feat-pair">
   <figure><Fixed arrows={mine} label="Yours"/><figcaption><b>Yours</b><span>{`Error ${myReading.loss.toFixed(4)}`}</span></figcaption></figure>
   <figure><Fixed arrows={outcome?outcome.arrows:runs[0]!.values} label={outcome?'Best trained':'Training'}/><figcaption><b>{outcome?'Best trained':'Training'}</b><span>{outcome?`Error ${outcome.reading.loss.toFixed(4)}`:''}</span></figcaption></figure>
  </div>
  <div class="feat-verdict" role="status">{outcome&&<>
   <p class="feat-says">{`You earn ${outcome.points} of ${PACK}.`} {outcome.points===PACK?'Your packing is as good as the trained one.':faultText(packFault(mine,outcome.arrows,examples))}</p>
   <p>Training spread all five ideas evenly, like a fan. Rare ideas are seldom on together, so they can share the space, and a cut-off removes the small spill onto neighbours. The 2022 paper calls this superposition. Had each idea been on in 4 of 5 examples, the same training would have kept only two.</p>
   <button type="button" class="game-btn is-primary" onClick={onNext}>Hide the arrows</button></>}</div>
 </div>;
}

const DOTS=360;
type Dot=[number,number];
function Dots({dots,lit}:{dots:Dot[];lit?:((x:number,y:number)=>boolean)|undefined}){return <g class="feat-dots">{dots.map(([x,y])=>{const on=lit?.(x,y);return <circle cx={(x*100).toFixed(1)} cy={(-y*100).toFixed(1)} r={on?4.5:2.6} class={on?'is-lit':''}/>;})}</g>;}
function Untangle({arrows,dots,pins,onPin,onNext}:{arrows:Arrows;dots:Dot[];pins:number[];onPin:(angle:number)=>void;onNext:()=>void}){
 const [angle,setAngle]=useState(0),svg=useRef<SVGSVGElement>(null),[held,setHeld]=useState(false),spent=pins.length===5;
 const turn=(e:PointerEvent)=>{const box=svg.current!.getBoundingClientRect();setAngle(degrees(e.clientX-box.left-box.width/2,-(e.clientY-box.top-box.height/2)));};
 const [x,y]=polar(angle,1.36),cut=CUTOFF*100,judged=pins.map(p=>probeShares(p,arrows)),seen=new Set<number>();
 return <><p>Each dot is one example, stored as two numbers, with its label removed. The probe fires for the dots beyond the dashed line. Pin it where you think it fires for one idea only. You have five pins for five ideas.</p>
 <div class="feat-pack">
  <div class="feat-stage-plane">
   <Plane label="What the two numbers held, one dot per example" svgRef={svg} onPointerMove={(e:PointerEvent)=>held&&turn(e)} onPointerUp={()=>setHeld(false)} onPointerCancel={()=>setHeld(false)} onClick={(e:PointerEvent)=>!spent&&turn(e)}>
    <Dots dots={dots} lit={spent?undefined:(px,py)=>probeFires(angle,px,py)>0}/>
    {spent?IDEAS.map((_,i)=><Arrow i={i} x={arrows[2*i]!} y={arrows[2*i+1]!}/>):<>
     <g transform={`rotate(${-angle})`}><path d={`M${cut} -150V150`} class="feat-cut"/></g>
     <path d={`M0 0L${at(x,y)}`} class="feat-probe"/>
     <circle cx={x*100} cy={-y*100} r="13" class="feat-knob" onPointerDown={(e:PointerEvent)=>{e.preventDefault();svg.current!.setPointerCapture(e.pointerId);setHeld(true);}}/>
     {pins.map(p=>{const [a,b]=polar(p,1.1),[c,d]=polar(p,1.42);return <path d={`M${at(a,b)}L${at(c,d)}`} class="feat-pin"/>;})}</>}
   </Plane>
   {!spent&&<label class="feat-range"><span>{`Probe points at ${angle}°`}</span><input type="range" min={0} max={359} step={1} value={angle} onInput={e=>setAngle(Number(e.currentTarget.value))}/></label>}
   <div class="feat-actions">{spent?<button type="button" class="game-btn is-primary" onClick={onNext}>Can a machine find them?</button>:<button type="button" class="game-btn is-primary" onClick={()=>onPin(angle)}>Pin this direction</button>}</div>
  </div>
  <div class="feat-panel">
   <p>Read one of the two numbers by itself and unrelated ideas answer together:</p>
   <dl class="feat-list is-wide"><dt>Number 1, going up</dt><dd><ShareBar shares={numberShares(1,arrows)}/></dd><dt>Number 1, going down</dt><dd><ShareBar shares={numberShares(-1,arrows)}/></dd></dl>
   <p>A direction can do better. Your pins:</p>
   <dl class="feat-list" aria-live="polite">{Array.from({length:5},(_,k)=>{const s=judged[k];if(!s)return <><dt>{`Pin ${k+1}`}</dt><dd class="is-empty">–</dd></>;
    const alone=s.share[s.top]!>=ISOLATED,again=alone&&seen.has(s.top);if(alone)seen.add(s.top);
    return <><dt>{`Pin ${k+1}`}</dt><dd><ShareBar shares={s}/><small>{!s.total?'Fires for nothing':again?`${IDEAS[s.top]!.name} again`:alone?`${IDEAS[s.top]!.name}, +${PIN}`:'Mixed'}</small></dd></>;})}</dl>
  </div>
 </div></>;
}

const verdicts:Record<Entry['verdict'],string>={found:'found',copy:'split',blend:'blend',dead:'dead'};
function DictPlane({dict,dots,label}:{dict:Dictionary;dots:Dot[];label:string}){
 return <Plane label={label} axes={false}><Dots dots={dots}/>{IDEAS.map((_,i)=><Arrow i={i} x={dict.arrows[2*i]!*1.16} y={dict.arrows[2*i+1]!*1.16} big faint/>)}
  {Array.from({length:dict.entries},(_,k)=>{const size=length(dict.directions,k)||1,x=dict.directions[2*k]!/size,y=dict.directions[2*k+1]!/size;return <path d={`M0 0L${at(x*.92,y*.92)}`} class="feat-entry"/>;})}</Plane>;
}
function Entries({entries}:{entries:Entry[]}){return <ol class="feat-entries">{entries.map(e=><li><ShareBar shares={e}/><small>{verdicts[e.verdict]}</small></li>)}</ol>;}
function Learned({arrows,dots,first,active,onDone,onNext}:{arrows:Arrows;dots:Dot[];first:number;active:boolean;onDone:(dict:Dictionary,entries:Entry[])=>void;onNext:()=>void}){
 const dict=useMemo(()=>newDictionary(first,8,arrows,RARE),[]);
 const training=useTraining(steps=>trainDictionary(dict,steps),active);
 const entries=useMemo(()=>training.done?judge(dict):null,[training.done]);
 useEffect(()=>{if(entries)onDone(dict,entries);},[entries]);
 const count=(kind:Entry['verdict'])=>entries?.filter(e=>e.verdict===kind).length??0;
 return <div class="feat-trained">
  <p>A program now sees only the dots. It learns a list of eight directions and tries to explain each dot with as few of them as it can. Researchers call such a list a dictionary.</p>
  <Progress training={training} what="Learning eight directions"/>
  <div class="feat-pair">
   <figure><DictPlane dict={dict} dots={dots} label="The eight directions over the dots"/></figure>
   {entries&&<Entries entries={entries}/>}
  </div>
  <div class="feat-verdict" role="status">{entries&&<>
    <p class="feat-says">{`It found ${foundIdeas(entries).length} of 5 ideas.`}</p>
    <p>{`The spare directions found nothing new. Split from an idea that already had one: ${count('copy')}. Stuck between ideas: ${count('blend')}. Never fire: ${count('dead')}.`}</p>
    <button type="button" class="game-btn is-primary" onClick={onNext}>Turn one up</button></>}</div>
 </div>;
}

function Turned({arrows,dict,entry,h,times,idea}:{arrows:Arrows;dict:Dictionary;entry:number;h:[number,number];times:number|null;idea:number}){
 const reach=Math.max(1,Math.hypot(h[0],h[1])/1.32),x=dict.directions[2*entry]!,y=dict.directions[2*entry+1]!,angle=Math.atan2(y,x)*180/Math.PI,half=150*reach;
 return <Plane label={`The stored dot, ${Math.hypot(h[0],h[1]).toFixed(1)} from the middle`} half={half} axes={reach<1.05}>
  {times!==null&&<g transform={`rotate(${-angle})`}><rect x={-2*half} y={-2*half} width={2*half} height={4*half} class="feat-silent"/><path d={`M0 ${-2*half}V${2*half}`} class="feat-cut"/></g>}
  <path d={`M0 0L${at(h[0],h[1])}`} class={`feat-push idea-${idea}`}/>
  {IDEAS.map((_,i)=><Arrow i={i} x={arrows[2*i]!} y={arrows[2*i+1]!} zoom={Math.min(reach,1.7)}/>)}
  <rect x={h[0]*100-9*reach} y={-h[1]*100-9*reach} width={18*reach} height={18*reach} class="feat-sum" transform={`rotate(45 ${h[0]*100} ${-h[1]*100})`}/>
 </Plane>;
}
function Clamp({outcome,dict,entries,examples,onScore,done,onNext}:{outcome:Outcome;dict:Dictionary;entries:Entry[];examples:Examples;onScore:(right:number)=>void;done:boolean;onNext:()=>void}){
 const {arrows,reading}=outcome,found=foundIdeas(entries),[idea,setIdea]=useState(found[0]??0),[calls,setCalls]=useState<(boolean|undefined)[]>([]),[times,setTimes]=useState<number|null>(null);
 const entry=entries.findIndex(e=>e.verdict==='found'&&e.top===idea),topic=farthest(arrows,idea),most=useMemo(()=>strongest(dict,entry,examples),[entry]);
 const before:[number,number]=[arrows[2*topic]!*.7,arrows[2*topic+1]!*.7],h=times===null?before:clamp(dict,entry,before,times*most);
 const now=readBack(arrows,reading.bias,h),ten=readBack(arrows,reading.bias,clamp(dict,entry,before,10*most)),scale=Math.max(...ten,1);
 const right=ten.map((v,i)=>calls[i]===v>.005),score=right.filter(Boolean).length;
 useEffect(()=>{
  if(!done||times===10)return undefined;
  if(reducedMotion()){setTimes(10);return undefined;}
  let k=0;const timer=setInterval(()=>{k++;setTimes(k);if(k>=10)clearInterval(timer);},90);return ()=>clearInterval(timer);
 },[done]);
 return <div class="feat-pack">
  <div class="feat-stage-plane"><Turned arrows={arrows} dict={dict} entry={entry} h={h} times={times} idea={times===null?topic:idea}/>
   {done&&<label class="feat-range"><span>{`${IDEAS[idea]!.name} held at ${times??0}× its maximum`}</span><input type="range" min={0} max={10} step={.5} value={times??0} onInput={e=>setTimes(Number(e.currentTarget.value))}/></label>}
  </div>
  <div class="feat-panel">
   {!done&&<><p id="feat-choose">Pick one idea it found, to turn up:</p>
   <div class="feat-pick" role="group" aria-labelledby="feat-choose">{found.map(i=><button type="button" aria-pressed={idea===i} onClick={()=>{setIdea(i);setCalls([]);}}><Badge i={i}/>{IDEAS[i]!.name}</button>)}</div></>}
   <p>{`This example is only about ${IDEAS[topic]!.name}. Now hold the ${IDEAS[idea]!.name} direction at 10 times the strongest it ever reached. Which ideas will the model report?`} {!done&&<span>{`A right call earns ${CALL}. A wrong one loses ${CALL}.`}</span>}</p>
   <div class="feat-rows is-calls" role="group" aria-label="What the model reports">{IDEAS.map((name,i)=><div class={`feat-row idea-${i}`}>
    <Badge i={i}/><span class="feat-name">{name.name}</span>
    {done?<><span class="feat-track is-wide"><i class="is-out" style={`--value:${now[i]!/scale}`}/></span><b class="feat-pct">{now[i]!.toFixed(1)}</b>{/* The calls were about 10×, so they are only marked there. */}<small class={right[i]?'is-right':'is-wrong'}>{times===10&&(right[i]?'✓ called':'✗ missed')}</small></>
     :<span class="feat-calls" role="group" aria-label={name.name}>{[true,false].map(v=><button type="button" aria-pressed={calls[i]===v} onClick={()=>setCalls(IDEAS.map((_,k)=>k===i?v:calls[k]))}>{v?'Reported':'Silent'}</button>)}</span>}
   </div>)}</div>
   {!done?<div class="feat-actions"><button type="button" class="game-btn is-primary" disabled={IDEAS.some((_,i)=>calls[i]===undefined)} onClick={()=>onScore(score)}>Hold it at 10×</button></div>
   :<div class="feat-verdict" role="status"><p class="feat-says">{`${IDEAS[idea]!.name} drowns out ${IDEAS[topic]!.name}. You called ${score} of 5, +${callPoints(score)}.`}</p>
    <p>The push lands on every arrow on its side of the dashed line and silences every arrow on the shaded side. Ideas that share space get dragged along.</p>
    <p>Anthropic did this to a direction for the Golden Gate Bridge in Claude 3 Sonnet. Held at 10 times its maximum, it made the model describe itself as the bridge. In the AxBench tests of 2025, plain prompting steered models better than this method did.</p>
    <button type="button" class="game-btn is-primary" onClick={onNext}>See your score</button></div>}
  </div>
 </div>;
}

export const featureStars=(points:number)=>starsFor(points,[45,68,88]);
export default function Features(){
 const touch=usePlayed('features'),root=useRef<HTMLDivElement>(null),lead=useRef<HTMLHeadingElement>(null),active=useGameActive(root);
 const [game,setGame]=useState(0),[stage,setStage]=useState<Stage>('pack');
 const [arrows,setArrows]=useState<Arrows>(start),[mine,setMine]=useState<Reading|null>(null);
 const [points,setPoints]=useState(0),[pins,setPins]=useState<number[]>([]),[calls,setCalls]=useState(0);
 const [outcome,setOutcome]=useState<Outcome|null>(null),[book,setBook]=useState<{dict:Dictionary;entries:Entry[]}|null>(null),[result,setResult]=useState<GameResult|null>(null);
 const examples=useMemo(()=>makeExamples(RARE),[]),first=STARTS[game%STARTS.length]!;
 const dots=useMemo<Dot[]>(()=>outcome?examples.rows.slice(0,DOTS).map(x=>IDEAS.reduce<Dot>((sum,_,i)=>[sum[0]+outcome.arrows[2*i]!*x[i]!,sum[1]+outcome.arrows[2*i+1]!*x[i]!],[0,0])):[],[outcome]);
 const add=(more:number)=>setPoints(p=>p+more);
 usePart(root,stage==='clamped'?'clamp':stage);
 const go=(next:Stage)=>{touch();setStage(next);if(next!=='clamped')requestAnimationFrame(()=>lead.current?.focus({preventScroll:true}));};
 const pinned=outcome?pinPoints(pins,outcome.arrows)/PIN:0;
 const finish=()=>setResult({slug:'features',stars:featureStars(points),score:{value:points,max:100,label:'Points'},
  headline:`I scored ${points} of 100 finding ideas hidden inside two numbers.`,
  detail:`You pinned ${pinned} of 5 ideas from the dots alone, and called ${calls} of 5 when one was turned up. In 2024 Templeton and colleagues did both inside Claude 3 Sonnet, with lists of up to 34 million directions. Some of them stood for one idea each.`,
  shareText:`I tried to pack five ideas into two numbers, find them again and turn one up to 10×. ${points}/100 against a model trained in my browser.`});
 const replay=()=>{setGame(g=>g+1);setStage('pack');setArrows(start());setMine(null);setPoints(0);setPins([]);setCalls(0);setOutcome(null);setBook(null);setResult(null);};
 const round=stage==='pack'||stage==='trained'?1:2;
 const goal=round===1?'Pack five ideas into two numbers so each can be read back.':stage==='clamp'||stage==='clamped'?'Turn one idea up and predict what the model reports.':'Find the five ideas again from the dots alone.';
 const title=stage==='trained'?'What training found':stage==='untangle'?'Untangle the dots':stage==='dictionary'?'Can a machine find them?':'Turn it up';
 return <div class="later-game feat-game" ref={root}>
  <GoalBar goal={goal} status={result?'Done':`Round ${round} of 2`} score={{value:points,max:100,label:'Points'}}/>
  {result?<ResultCard result={result} onReplay={replay}/>:<>
   {stage!=='pack'&&<h3 class="feat-title" tabIndex={-1} ref={lead}>{title}</h3>}
   {stage==='pack'&&<Pack key={game} arrows={arrows} setArrows={next=>{touch();setArrows(next);}} examples={examples} onLock={reading=>{setMine(reading);go('trained');}}/>}
   {stage==='trained'&&mine&&<Trained mine={arrows} myReading={mine} examples={examples} first={first} active={active} onDone={o=>{setOutcome(o);add(o.points);}} onNext={()=>go('untangle')}/>}
   {stage==='untangle'&&outcome&&<Untangle arrows={outcome.arrows} dots={dots} pins={pins} onPin={angle=>{const next=[...pins,angle];add(pinPoints(next,outcome.arrows)-pinPoints(pins,outcome.arrows));setPins(next);}} onNext={()=>go('dictionary')}/>}
   {stage==='dictionary'&&outcome&&<Learned arrows={outcome.arrows} dots={dots} first={first} active={active} onDone={(dict,entries)=>setBook({dict,entries})} onNext={()=>go('clamp')}/>}
   {(stage==='clamp'||stage==='clamped')&&outcome&&book&&<Clamp outcome={outcome} dict={book.dict} entries={book.entries} examples={examples} done={stage==='clamped'} onScore={right=>{setCalls(right);add(callPoints(right));go('clamped');}} onNext={finish}/>}
  </>}
  <p class="toy-note">The five ideas are labels we made up. The training is real and runs on your device. Claude 3 Sonnet stores far more than two numbers, and its largest dictionary had about 34 million entries.</p>
 </div>;
}
