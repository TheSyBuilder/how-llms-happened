import '../i18n/preact';
import '../styles/games/transformer.css';
import type {ComponentChildren} from 'preact';
import {useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks';
import GoalBar from './game/GoalBar';
import ResultCard,{type GameResult} from './game/ResultCard';
import {usePart} from './game/usePart';
import {markPlayed} from '../lib/progress';
import {DEFAULT_SENTENCE,sentenceWords} from '../lib/my-sentence';
import SentenceBox,{useSentence} from './sentence/SentenceBox';
import {useVectors} from './sentence/vectors';
import {W1,W2,W3,labelWith,withWords} from './sentence/words';
import {attend,bestKind,buildRounds,headEnding,headStars,GAIN,KINDS,kindsOf,MIN_WORDS,playable,POSITION_LABELS,projection,replaceWord,swapWords,topOthers,WIDTH,type Reading,type Round,type Scene,type Trend} from './attention-head';

const pct=(share:number)=>`${share>0&&share<.005?'<1':Math.round(share*100)}%`;
const num=(value:number)=>(Math.abs(value)<.005?0:value).toFixed(2).replace('-','−');
const zeros=KINDS.map(()=>0);
type Pair={from?:number;to?:number};
/** Pointing at or focusing a word, a line's end or a cell lights the same pair everywhere. */
const lights=(setHot:(pair:Pair)=>void)=>(pair:Pair)=>{const on=()=>setHot(pair);return {onPointerEnter:on,onFocus:on,onBlur:()=>setHot({})};};

/** The numbers of a query, key or value as a row of bars around a middle line. */
function Shape({values,tone,scale=GAIN*.72}:{values:readonly number[];tone:'query'|'key'|'mix';scale?:number}){
 const step=7,w=values.length*step+1;
 return <svg class={`tf-shape is-${tone}`} viewBox={`0 0 ${w} 24`} style={`--w:${w}`} aria-hidden="true">
  <path class="tf-shape-line" d={`M0 12H${w}`}/>
  {values.map((value,i)=>{const h=Math.min(11,Math.abs(value)/scale*11);return <rect x={i*step+1} y={value>0?12-h:12} width={step-2} height={h}/>;})}
 </svg>;
}

type BoardProps={
 scene:Scene;reading:Reading;look:number;hidden:boolean;busy:boolean;
 hot:Pair;setHot:(pair:Pair)=>void;pin:number|undefined;
 shapes:boolean;picks?:boolean;picked?:number|undefined;answers?:number[]|undefined;ghost?:{at:number;share:number}|undefined;marked?:number[]|undefined;
 onLook:(i:number)=>void;onTo:(i:number)=>void;
};
function Board({scene,reading,look,hidden,busy,hot,setHot,pin,shapes,picks=false,picked,answers,ghost,marked,onLook,onTo}:BoardProps){
 const {words,causal}=scene,n=words.length,from=hidden?look:hot.from??look,row=reading.shares[from]!;
 const light=lights(setHot),to=hot.to??pin,masked=(j:number)=>causal&&j>from;
 // The viewBox is 100 wide and one unit tall per row, stretched to the grid area, so a line meets its rows at any width.
 return <div class={`tf-board${shapes?'':' is-plain'}`} dir="ltr" style={`--n:${n}`} onPointerLeave={()=>setHot({})}>
  <p class="tf-head is-from">Asks <small>query</small></p><p class="tf-head is-to">Offers <small>key</small></p>
  <svg class="tf-lines" viewBox={`0 0 100 ${n}`} preserveAspectRatio="none" aria-hidden="true">
   {words.map((_,j)=>{
    const share=hidden?0:row[j]!,lit=to===j,guess=hidden&&picked===j;
    if(masked(j)&&!guess)return null;
    return <path key={j} data-line={`${from}-${j}`} class={`tf-line${hidden?' is-unknown':''}${lit?' is-hot':''}${guess?' is-guess':''}`} d={`M0 ${from+.5}C45 ${from+.5} 55 ${j+.5} 100 ${j+.5}`} style={hidden?undefined:`--share:${share}`}/>;
   })}
  </svg>
  {words.map((word,i)=><button type="button" key={`from${i}`} class={`tf-from${from===i?' is-looking':''}${hot.from===i?' is-hot':''}`} style={`grid-row:${i+2}`} data-from={i} aria-pressed={look===i} aria-label={labelWith(`${W1}, word ${i+1}, looks`,word)} disabled={busy||hidden} onClick={()=>onLook(i)} {...light({from:i})}>
   <span class="tf-word" translate={false}>{word}</span>{shapes&&from===i&&<Shape values={reading.queries[i]!} tone="query"/>}
  </button>)}
  {words.map((word,j)=>{
   const off=masked(j),share=row[j]!,state=answers?.includes(j)?' is-answer':answers&&picked===j?' is-miss':'';
   return <button type="button" key={`to${j}`} class={`tf-to${picks?' is-choice':''}${to===j?' is-hot':''}${off?' is-off':''}${state}${marked?.includes(j)?' is-marked':''}`} style={`grid-row:${j+2}`} data-to={j}
    aria-pressed={picks?picked===j:pin===j} disabled={busy||(picks&&j===look)} aria-label={labelWith(`${W1}, word ${j+1}${hidden?'':off?', hidden':`, ${pct(share)}`}`,word)}
    onClick={()=>onTo(j)} {...light({to:j})}>
    <span class="tf-word" translate={false}>{word}</span>{shapes&&<Shape values={reading.keys[j]!} tone="key"/>}
    <span class="tf-bar">{!hidden&&!off&&<i style={`--share:${share}`}/>}{ghost?.at===j&&<b style={`--share:${ghost.share}`}/>}</span>
    <span class="tf-share">{hidden?picks&&j===look?'itself':picked===j?'guess':off?'hidden':'?':off?'hidden':pct(share)}</span>
   </button>;
  })}
 </div>;
}

/** Every word's shares at once. Arrow keys move between cells; one cell is in the tab order. */
function HeatMap({scene,reading,look,hot,setHot,to,onPick}:{scene:Scene;reading:Reading;look:number;hot:Pair;setHot:(pair:Pair)=>void;to:number|undefined;onPick:(from:number,to:number)=>void}){
 const {words,causal}=scene,n=words.length,root=useRef<HTMLDivElement>(null);
 const from=hot.from??look,at=[look,Math.min(to??0,n-1)];
 const key=(event:KeyboardEvent,i:number,j:number)=>{
  const step={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[event.key];
  if(!step)return;
  event.preventDefault();
  root.current?.querySelector<HTMLElement>(`[data-cell="${Math.min(n-1,Math.max(0,i+step[0]!))}-${Math.min(n-1,Math.max(0,j+step[1]!))}"]`)?.focus();
 };
 return <figure class="tf-heat" dir="ltr">
  <figcaption>Every word at once <span>Rows ask, columns offer.</span></figcaption>
  <div class="tf-grid" ref={root} role="group" aria-label="Every word at once" style={`--n:${n}`} onPointerLeave={()=>setHot({})}>
   <span/>{words.map((_,j)=><span class={`tf-col${(hot.to??to)===j?' is-hot':''}`} aria-hidden="true">{j+1}</span>)}
   {words.map((word,i)=><>
    <span class={`tf-row${from===i?' is-hot':''}`} aria-hidden="true"><span translate={false}>{word}</span> <small>{i+1}</small></span>
    {words.map((other,j)=>{
     const off=causal&&j>i,share=reading.shares[i]![j]!,lit=from===i&&(hot.to??to)===j;
     return <button type="button" data-cell={`${i}-${j}`} class={`tf-cell${off?' is-off':''}${lit?' is-hot':''}${share>=.5?' is-strong':''}`} style={off?undefined:`--mix:${share>=.5?100:Math.round(48*Math.sqrt(share*2))}%`} tabIndex={at[0]===i&&at[1]===j?0:-1}
      aria-label={labelWith(`${W1} to ${W2}: ${off?'hidden':pct(share)}`,word,other)} onKeyDown={event=>key(event,i,j)} onClick={()=>onPick(i,j)} {...lights(setHot)({from:i,to:j})}>{off?'–':Math.round(share*100)}</button>;
    })}
   </>)}
  </div>
 </figure>;
}

/** One pair, from the two shapes to the share. */
function Numbers({scene,reading,from,to}:{scene:Scene;reading:Reading;from:number;to:number}){
 const {words,kinds,causal,position}=scene,q=reading.queries[from]!,k=reading.keys[to]!,off=causal&&to>from;
 const labels=[...KINDS.map(kind=>kind.label as string),...(position?POSITION_LABELS:[])],share=reading.shares[from]![to]!;
 const bar=(value:number)=><span class="tf-half" style={`--v:${Math.max(-1,Math.min(1,value/GAIN/.8))}`}><i class={value<0?'is-minus':''}/></span>;
 return <div class="tf-numbers">
  <h3>{withWords(`“${W1}” asks “${W2}”`,words[from]!,words[to]!)}</h3>
  <table dir="ltr">
   <thead><tr><td/><th scope="col" class="is-query">asks</th><th scope="col" class="is-key">offers</th><th scope="col">product</th></tr></thead>
   <tbody>{labels.map((label,d)=><tr><th scope="row">{label}</th><td class="is-query">{bar(q[d]!)}<span class="screen-reader-only">{num(q[d]!)}</span></td><td class="is-key">{bar(k[d]!)}<span class="screen-reader-only">{num(k[d]!)}</span></td><td>{num(q[d]!*k[d]!)}</td></tr>)}</tbody>
  </table>
  <p class="tf-quiet">Where both bars lean the same way, the score goes up. Where they lean apart, it goes down.</p>
   <dl dir="ltr">
    <div><dt>Score, the products added up</dt><dd data-testid="score">{num(reading.scores[from]![to]!)}</dd></div>
    <div><dt>{`Scaled, divided by √${WIDTH}`}</dt><dd data-testid="scaled">{num(reading.scaled[from]![to]!)}</dd></div>
    {causal&&<div><dt>{off?'Mask: later word':'Mask: earlier word'}</dt><dd>{off?'−∞':'kept'}</dd></div>}
    <div class="is-total"><dt>Share, after softmax</dt><dd data-testid="share">{off?'0%':`${(share*100).toFixed(1)}%`}</dd></div>
   </dl>
   <p class="tf-mix"><span><Shape values={kinds[from]!} tone="mix" scale={.8}/> before</span><span><Shape values={reading.outputs[from]!} tone="mix" scale={.8}/> after</span></p>
   <p class="tf-quiet">{withWords(`“${W1}” takes its share of each word’s value and adds them up. That mix is what it carries on.`,words[from]!)}</p>
 </div>;
}

type Pick=number|Trend;
/** One question before an answer: nothing picked, pointed at or pinned. */
const open={pick:undefined as Pick|undefined,told:false,option:undefined as number|undefined,look:undefined as number|undefined,pin:undefined as number|undefined,hot:{} as Pair};
const start={...open,index:0,right:0,free:false,lab:null as Scene|null};
type Play=typeof start;
const trends:[Trend,string][]=[['more','It goes up'],['less','It goes down'],['same','Exactly the same']];

function question(round:Round):ComponentChildren{
 const {before:{words},from,watch=0,other=0}=round,me=words[from]!;
 const share=pct(attend(round.before).shares[from]![watch]!);
 switch(round.id){
  case 'match':return withWords(`“${W1}” is looking around the sentence. Which other word will get most of its attention?`,me);
  case 'future':return withWords(`Now later words are hidden, as they are while a model writes. Which other word will “${W1}” turn to?`,me);
  case 'swap':return withWords(`“${W1}” gives “${W2}” ${share}. Swap “${W2}” with “${W3}” and touch nothing else. What happens to that share?`,me,words[watch]!,words[other]!);
  case 'place':return withWords(`Now each word also carries its place in the line, and close places match better. Make the same swap. “${W1}” gave “${W2}” ${share}. What happens to that share?`,me,words[watch]!);
  case 'change':return withWords(`Take out “${W2}” and put in a new word. Which one will get the most from “${W1}”?`,me,words[watch]!);
  case 'partner':return withWords(`Each reader like this is called a head. A second head asks for partners. People and animals want doing words. Doing words want people, animals and food. Which other word will “${W1}” pick?`,me);
 }
}
function verdict(round:Round):ComponentChildren{
 const {from,watch=0,other=0,before,after}=round,read=attend(after),row=read.shares[from]!,me=before.words[from]!,answer=round.answers[0]!;
 switch(round.id){
  case 'match':return withWords(`“${W1}” gets ${pct(row[answer as number]!)}. Their numbers agree most on “${bestKind(read,from,answer as number)}”.`,after.words[answer as number]!);
  case 'future':return withWords(`“${W1}” gets ${pct(row[answer as number]!)}. The shares always add up to 100%, so “${W2}” keeps ${pct(row[from]!)} for itself.`,after.words[answer as number]!,me);
  case 'swap':return withWords(`Still ${pct(row[other]!)}. The score uses those two words and nothing else. So far, a sentence is just a bag of words.`);
  case 'place':{
   const was=pct(attend(before).shares[from]![watch]!),now=pct(row[other]!);
   return withWords(`From ${was} to ${now}. “${W1}” stands somewhere else now, and with places added, word order counts.`,before.words[watch]!);
  }
  case 'change':return withWords(`“${W1}” gets the most. Its numbers agree best with “${W2}”. Tap a word above to try it.`,round.options![answer as number]!.word,me);
  case 'partner':{
   const first=topOthers(attend({...after,head:1}).shares[from]!,from,after.words)[0]!;
   return withWords(`“${W1}” gets ${pct(row[answer as number]!)}. The first head gave most to “${W2}”. The real Transformer ran eight heads at once and learned what each looks for.`,after.words[answer as number]!,after.words[first]!);
  }
 }
}

export default function AttentionToy(){
 const [sentence,setSentence]=useSentence(),{data,failed,retry}=useVectors();
 const root=useRef<HTMLDivElement>(null),played=useRef(false),next=useRef<HTMLButtonElement>(null),prompt=useRef<HTMLParagraphElement>(null);

 const typed=useMemo(()=>sentenceWords(sentence.text),[sentence]);
 const setup=useMemo(()=>{
  if(!data)return null;
  const rows=projection(data),kindsFor=(word:string)=>kindsOf(data,rows,data.index.get(word)!);
  const known=(text:string)=>sentenceWords(text).map(w=>w.key).filter(w=>data.index.has(w));
  let words=known(sentence.text);const enough=playable(words),count=new Set(words).size;
  if(!enough)words=known(DEFAULT_SENTENCE);
  const kinds=words.map(kindsFor);
  return {words,kinds,enough,count,rounds:buildRounds(words,kinds,kindsFor),missing:[...new Set(typed.filter(w=>!data.index.has(w.key)).map(w=>w.shown))]};
 },[data,sentence]);
 const rounds=setup?.rounds;
 const base:Scene=useMemo(()=>setup?{words:setup.words,kinds:setup.kinds,head:1,causal:false,position:false}:{words:typed.map(w=>w.key),kinds:typed.map(()=>zeros),head:1,causal:false,position:false},[setup,typed]);
 // Word numbers mean something in one sentence only, so the state names the words it belongs to. With any other words,
 // the render that first shows them already starts fresh.
 const [saved,setSaved]=useState({of:base,play:start});
 const {index,pick,told,right,option,look,pin,hot,free,lab}=saved.of===base?saved.play:start;
 const set=(part:Partial<Play>)=>setSaved(now=>({of:base,play:{...(now.of===base?now.play:start),...part}}));
 const setHot=(pair:Pair)=>set({hot:pair});
 usePart(root,free?'free':index);

 const round=rounds?.[index],finished=!!rounds&&index>=rounds.length,inLab=free||finished;
 const scene:Scene=inLab?lab??base:!round?base:!told?round.before:round.id==='change'&&option!==undefined?replaceWord(round.before,round.watch!,round.options![option]!.word,round.options![option]!.kinds):round.after;
 const reading=useMemo(()=>attend(scene),[scene]);
 const hidden=!round&&!inLab||!inLab&&!told&&!!round?.hide;
 const looking=look??(inLab?Math.min(1,scene.words.length-1):round?.from??0);
 const wordPick=!inLab&&!!round&&round.hide;
 const answers=wordPick&&told?round.answers as number[]:undefined;
 // The word the question is about: where it stands now.
 const subject=!round||inLab?undefined:round.hide?answers?.[0]:told&&round.other!==undefined?round.other:round.watch;
 const target=pin??(typeof pick==='number'&&wordPick&&!told?pick:undefined)??subject;
 const from=hidden?looking:hot.from??looking;
 const to=hot.to??target??(hidden?(from===0?1:0):topOthers(reading.shares[from]!,from,scene.words)[0]!);
 const ghost=told&&round&&!inLab&&look===undefined&&(round.id==='swap'||round.id==='place')?{at:round.other!,share:attend(round.before).shares[round.from]![round.watch!]!}:undefined;
 const correct=pick!==undefined&&!!round&&round.answers.includes(pick);

 const touch=()=>{if(!played.current){played.current=true;markPlayed('transformer');}};
 useLayoutEffect(()=>{if(told)next.current?.focus({preventScroll:true});},[told]);
 const lock=()=>{if(!round||pick===undefined||told)return;touch();set({told:true,hot:{},pin:undefined,...(round.answers.includes(pick)?{right:right+1}:{}),...(round.id==='change'?{option:round.answers[0] as number}:{})});};
 const advance=()=>{set({...open,index:index+1});requestAnimationFrame(()=>prompt.current?.focus({preventScroll:true}));};
 const tapWord=(j:number)=>{touch();set(wordPick&&!told?{pick:j}:{pin:pin===j?undefined:j});};
 const change=(part:Partial<Scene>)=>{touch();set({lab:{...scene,...part}});};
 const move=(by:number)=>{const at=looking+by;if(at<0||at>=scene.words.length)return;touch();set({lab:swapWords(scene,looking,at),look:at,pin:undefined});};

 const total=rounds?.length??6;
 const result:GameResult={slug:'transformer',headline:`You called ${right} of ${total} attention moves.`,detail:headEnding(right),idea:'The 2017 Transformer built a whole network on this step. Words look straight at one another instead of passing a message along, so training no longer has to go word by word.',score:{value:right,max:total,label:'Right'},stars:headStars(right),shareText:`I called ${right} of ${total} moves by a Transformer attention head.`};

 const lockButton=<button type="button" class="game-btn is-primary" disabled={pick===undefined} onClick={lock}>Lock it in</button>;

 const side=<>
  <Numbers scene={scene} reading={reading} from={from} to={Math.min(to,scene.words.length-1)}/>
  <HeatMap scene={scene} reading={reading} look={looking} hot={hot} setHot={setHot} to={target} onPick={(i,j)=>{touch();set({look:i,pin:j});}}/>
 </>;

 return <div class="tf-game" ref={root}>
  <GoalBar goal="Predict where each word will look." status={finished?'All six done':free?'Free play':`Question ${Math.min(index+1,total)} / ${total}`} score={{value:right,max:total,label:'Right'}}/>
  {finished&&<ResultCard result={result} onReplay={()=>set(start)}/>}
  {!setup&&<div class="tf-prompt" role="status">{failed?<><p>The word vectors did not load.</p><button type="button" class="game-btn" onClick={retry}>Try again</button></>:<p>Loading 5,006 word vectors…</p>}</div>}
  {setup&&(inLab?<section class="tf-lab" aria-label="Free play">
   <p class="tf-question" ref={prompt} tabIndex={-1}>Change anything and watch the lines.</p>
   <div class="tf-toggles" role="group" aria-label="Change the head">
    <button type="button" class="game-btn" aria-pressed={scene.causal} onClick={()=>change({causal:!scene.causal})}>Hide later words</button>
    <button type="button" class="game-btn" aria-pressed={scene.position} onClick={()=>change({position:!scene.position})}>Add places</button>
    <button type="button" class="game-btn" aria-pressed={scene.head===1} onClick={()=>change({head:1})}>Head 1: same kind</button>
    <button type="button" class="game-btn" aria-pressed={scene.head===2} onClick={()=>change({head:2})}>Head 2: partners</button>
    <button type="button" class="game-btn" disabled={looking===0} onClick={()=>move(-1)}><span>{withWords(`Move “${W1}” earlier`,scene.words[looking]!)}</span></button>
    <button type="button" class="game-btn" disabled={looking===scene.words.length-1} onClick={()=>move(1)}><span>{withWords(`Move “${W1}” later`,scene.words[looking]!)}</span></button>
   </div>
  </section>:round&&<div class="tf-prompt">
   <p class="tf-question" ref={prompt} tabIndex={-1}>{question(round)}</p>
   {!round.hide&&<div class="game-choices tf-choices" role="group" aria-label="Your prediction">{round.options?round.options.map((item,i)=><button type="button" class={told?(round.answers.includes(i)?'is-right':pick===i?'is-wrong':undefined):undefined} aria-pressed={told?option===i:pick===i} onClick={()=>{touch();set(told?{option:i,pin:undefined}:{pick:i});}}><span translate={false}>{item.word}</span>{told&&<small>{pct(item.share)}</small>}</button>)
    :trends.map(([id,label])=><button type="button" class={told?(round.answers.includes(id)?'is-right':pick===id?'is-wrong':undefined):undefined} aria-pressed={pick===id} disabled={told} onClick={()=>{touch();set({pick:id});}}>{label}</button>)}</div>}
   {!round.hide&&!told&&lockButton}
  </div>)}
  <div class={`tf-stage${inLab?' is-lab':''}`}>
   <div class="tf-main">
    <Board scene={scene} reading={reading} look={looking} hidden={hidden} busy={!setup} hot={hot} setHot={setHot} pin={target} shapes={inLab} picks={wordPick&&!told} picked={wordPick&&typeof pick==='number'?pick:undefined} answers={answers} ghost={ghost} marked={!wordPick&&subject!==undefined?[subject]:undefined} onLook={i=>{touch();set({look:i});}} onTo={tapWord}/>
    <div class="tf-verdict" role="status">{told&&round&&!inLab&&<p><strong>{correct?'Yes.':'Not this time.'}</strong> {verdict(round)}</p>}</div>
    {round&&!inLab&&<div class="tf-actions">
     {told?<button type="button" class="game-btn is-primary" ref={next} onClick={advance}>{index+1<total?'Next question':'See your result'}</button>:round.hide&&lockButton}
     <button type="button" class="game-btn" onClick={()=>{touch();set({...open,lab:null,free:true});}}>Skip to free play</button>
    </div>}
    {free&&!finished&&<div class="tf-actions"><button type="button" class="game-btn" onClick={()=>set({...open,lab:null,free:false})}>Back to the questions</button></div>}
   </div>
   {(inLab||told)&&(inLab?<div class="tf-side">{side}</div>:<details class="tf-more"><summary>See the numbers behind this</summary><div class="tf-side">{side}</div></details>)}
  </div>
  <SentenceBox sentence={sentence} onChange={next=>{touch();setSentence(next);}} id="tf-sentence" collapsed saved="Saved. The questions now use your sentence.">
   {setup&&!setup.enough&&<p class="tf-missing">{setup.count===1?`Only 1 of your words is in the list, and this game needs ${MIN_WORDS} different ones. The example is standing in.`:`Only ${setup.count} different words of yours are in the list, and this game needs ${MIN_WORDS}. The example is standing in.`}</p>}
   {setup?.enough&&setup.missing.length>0&&<p class="tf-missing">{withWords(`Sitting out: ${W1}. This page only has vectors for 5,006 common words.`,setup.missing.join(', '))}</p>}
  </SentenceBox>
  <p class="toy-note">The word vectors are real (GloVe, 2014). The rules that turn them into queries and keys were set by hand, not trained.</p>
 </div>;
}
