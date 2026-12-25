import '../../i18n/preact';
import '../../styles/games/induction-heads.css';
import {useLayoutEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import InductionBoard,{type BoardProps,type Look} from './InductionBoard';
import {InductionEvidence} from './InductionFigures';
import {answer,layerRoles,looksAt,needed,run,type Role,type Run} from './induction-net';
import {usePart} from '../game/usePart';
import {usePlayed} from './played';

export const presets=['mapsum','catdoc','bluebl'];
export const madeUp=['zorb','flim','quax'];
const MAX_TYPED=6;
export const clean=(value:string,max:number)=>value.toLowerCase().replace(/[^a-z]/g,'').slice(0,max);
/** The case works when the answer hangs on exactly the pair: cutting either one changes it, cutting anything else does not. */
export const isCase=(text:string)=>text.length>1&&needed(text).join()==='previous,induction';
export function whyNot(text:string):string {
 const last=text.at(-1);
 if(!last||text.length<2)return 'Type at least two letters, and end on one you have already used.';
 if(!text.slice(0,-1).includes(last))return `“${last}” has not come up before, so there is nothing to copy. End on a letter you have already used.`;
 if(looksAt(run(text),'induction').length>1)return `“${last}” has been here more than once, so the look splits. Try another.`;
 return `Letter habits alone already say “${answer(text)}”, so no single cut changes it. Try another.`;
}
/** A made-up word is shown once whole, then again without its last letter. */
export const promptFor=(word:string)=>word+word.slice(0,-1);
export const wordFits=(word:string)=>word.length>=3&&new Set(word).size===word.length&&answer(promptFor(word),['induction'])!==word.at(-1);
export type Call={text:string;cut:Role;why:(now:string,last:string)=>string};
// One call of each kind per game. The honest answer always comes from running the network with that head off.
export const calls:Call[][]=[
 ['thinkt','queenq'].map(text=>({text,cut:'induction',why:(now:string)=>`Two heads voted for “${now}”: one copied it, the other knew it from habit.`})),
 [{text:'world',cut:'induction',why:(_,last)=>`“${last}” had not come up before, so this head had nothing to copy.`},{text:'cabinc',cut:'same',why:(_,last)=>`That head looks at the earlier “${last}” itself. The answer is the letter after it.`}],
 ['lampol','sundos'].map(text=>({text,cut:'previous',why:()=>'With no notes to match, the copying head finds nothing.'})),
 ['qatarq','tsarit'].map(text=>({text,cut:'induction',why:()=>'With nothing copied, letter habits win.'})),
];
export const MAX_SCORE=2+3+calls.length+1;
export const headStars=(score:number):0|1|2|3=>score>=9?3:score>=7?2:score>=5?1:0;
const names:Record<Role,string>={previous:'Notes the letter before',same:'Finds the same letter',first:'Watches the first letter',induction:'Matches a note, copies',habit:'Letter habits',vowel:'Watches the last vowel'};
const shuffled=<T,>(items:readonly T[])=>items.map(item=>[Math.random(),item] as const).sort((a,b)=>a[0]-b[0]).map(([,item])=>item);
const newGame=()=>({order:{1:shuffled(layerRoles[1]),2:shuffled(layerRoles[2])},calls:shuffled(calls.map(kind=>kind[Math.floor(Math.random()*kind.length)]!))});
const goals=['Find the two heads this answer depends on.','Say where a head looks before you see it.','Call each cut: same answer, or a new one?','A word nobody has ever used. Can it finish it?','What happens in models that were trained?'];
const strongest=(row:number[])=>row.reduce((best,w,i)=>w>row[best]!?i:best,0);
const lookFrom=(result:Run,role:Role,from:number):Look=>{const row=result.patterns[role][from]!,to=strongest(row);return {from,to,weight:row[to]!};};
/** Everything the copying head does from the last letter: its looks, the matching note and the copied letter. */
function circuit(result:Run,cut:readonly Role[]=[]):Partial<BoardProps> {
 const last=result.text.length,row=result.patterns.induction[last]!,looks=looksAt(result,'induction'),single=looks.length===1&&looks[0]!==0?looks[0]:undefined;
 return {notes:!cut.includes('previous'),above:cut.includes('induction')?[]:looks.map(to=>({from:last,to,weight:row[to]!})),match:cut.includes('induction')?undefined:single,copy:cut.includes('induction')||single===undefined||result.text[single-1]!==result.next[0]!.letter?undefined:single,next:result.next[0]!.letter};
}

export default function InductionHeads(){
 const touch=usePlayed('induction-heads');
 const [game,setGame]=useState(newGame);
 const [stage,setStage]=useState(0);const [step,setStep]=useState(0);const [score,setScore]=useState(0);
 const [text,setText]=useState(presets[0]!);
 const [cut,setCut]=useState<Role|null>(null);const [tested,setTested]=useState<Partial<Record<Role,string>>>({});
 const [naming,setNaming]=useState(false);const [picks,setPicks]=useState<Role[]>([]);
 // The player's answer to the current question; null while it is open.
 const [given,setGiven]=useState<number|null>(null);const [right,setRight]=useState(false);
 const [word,setWord]=useState(madeUp[0]!);const [result,setResult]=useState<GameResult|null>(null);
 const ask=useRef<HTMLParagraphElement>(null),nextButton=useRef<HTMLButtonElement>(null),moved=useRef(false),root=useRef<HTMLDivElement>(null);
 const done=given!==null;
 useLayoutEffect(()=>{if(done)nextButton.current?.focus({preventScroll:true});},[done]);
 usePart(root,stage);
 useLayoutEffect(()=>{if(moved.current)ask.current?.focus({preventScroll:true});},[stage,step]);
 const code=(role:Role)=>{const layer=layerRoles[1].includes(role)?1:2;return `${layer}${'ABC'[game.order[layer].indexOf(role)]}`;};
 const settle=(value:number,points:number,correct:boolean)=>{touch();setGiven(value);setRight(correct);setScore(s=>s+points);};
 const advance=()=>{
  moved.current=true;setGiven(null);setCut(null);setNaming(false);
  if(stage===1&&step<2||stage===2&&step+1<game.calls.length){setStep(step+1);return;}
  setStep(0);setStage(stage+1);
 };
 const replay=()=>{moved.current=false;setGame(newGame());setStage(0);setStep(0);setScore(0);setText(presets[0]!);setCut(null);setTested({});setNaming(false);setPicks([]);setGiven(null);setWord(madeUp[0]!);setResult(null);};
 const finish=()=>setResult({slug:'induction-heads',stars:headStars(score),score:{value:score,max:MAX_SCORE,label:'Correct calls'},
  headline:`I made ${score} of ${MAX_SCORE} correct calls about what a transformer does inside.`,
  detail:`${score===MAX_SCORE?'You followed the two heads all the way.':score>=5?'You followed the two heads, with a few slips.':'The two heads are easy to lose track of.'} One notes which letter came before, and the other matches the note and copies. The 2022 paper found pairs like this in trained models, and saw them form just as the models got better at learning from a prompt.`,
  shareText:`I took a tiny transformer apart and made ${score} of ${MAX_SCORE} correct calls. Two heads working together let it finish a word it has never seen.`});

 const changeText=(value:string)=>{touch();setText(value);setCut(null);setTested({});setNaming(false);setPicks([]);};
 const tryCut=(role:Role)=>{touch();if(cut===role){setCut(null);return;}setCut(role);setTested({...tested,[role]:answer(text,[role])});};
 const pick=(role:Role)=>setPicks(picks.includes(role)?picks.filter(r=>r!==role):picks.length<2?[...picks,role]:picks);
 const nameThem=()=>{const found=picks.filter(r=>r==='previous'||r==='induction').length;settle(found,found,found===2);};

 // Everything drawn below comes from one or two runs of the network.
 const call=game.calls[step],prompt=stage===2?call!.text:stage===3?promptFor(word):text;
 const off:Role[]=stage===0?cut&&!naming&&!done?[cut]:[]:stage===1&&step===2?['previous']:stage===2&&done?[call!.cut]:[];
 const full=run(prompt),now=off.length?run(prompt,off):full,said=full.next[0]!.letter,says=now.next[0]!.letter,last=prompt.length,lastLetter=prompt.at(-1)??'';
 const lookRole:Role=step===0?'previous':'induction',asked=stage===1?looksAt(now,lookRole):[];
 const caseOk=isCase(text),habit=stage===3?answer(prompt,['induction']):'';
 const known=stage>1||stage===1&&done&&step===2;
 let board:BoardProps={result:now,label:'The network reading its prompt',next:says};
 if(stage===0&&done)board={...board,...circuit(now),above:[],match:undefined,copy:undefined,notes:false};
 if(stage===1){
  const looks=[...Array(last).keys()].slice(2).map(from=>({...lookFrom(now,lookRole,from),quiet:true})),own=lookFrom(now,lookRole,last);
  const lines=step===2?done?[own]:[]:done?[]:looks;
  board={...board,roomy:true,[step===0?'below':'above']:lines,notes:step===1||step===0&&done,...(done&&given!==null?{picked:given}:{onPick:(place:number)=>{touch();const ok=asked.includes(place);settle(place,ok?1:0,ok);}})};
  if(step===1&&done)board={...board,...circuit(now)};
 }
 if(stage===2)board=done?{...board,...circuit(now,off)}:board;
 if(stage===3)board=done?{...board,...circuit(now)}:{...board,next:undefined};
 const question=!prompt?'Type a few letters for it to read.':stage===0?naming?'Which two heads can it not do without?':`It read “${text}” and says “${said}” comes next. Switch a head off and watch.`
  :stage===1?[`Lines show where ${code('previous')} looks from the earlier letters. Where does it look from the last “${lastLetter}”? Tap a tile.`,`The notes are in place. ${code('induction')} is about to answer “${said}”. Where does it look from the last “${lastLetter}”? Tap a tile.`,`Now ${code('previous')} is off and the notes are gone. Where does ${code('induction')} look?`][step]!
  :stage===2?`The answer is “${said}”. We switch off ${code(call!.cut)}. What happens?`
  :stage===3?`It will read “${prompt}”. What does it say next?`:'';
 const explain=stage===0?`It needs ${code('previous')} and ${code('induction')}. Cut either one and the answer is gone. The other four only nudge it.`
  :stage===1?[`It always looks one letter back, then pins that letter here as a note.`,`The note under “${said}” says “${lastLetter}”, the letter being read. So it looks there and copies “${said}”.`,'With no note to match, it rests on the start marker and copies nothing. A head in layer 2 depends on a head in layer 1.'][step]!
  :stage===2?`${says===said?`Still “${says}”.`:`“${said}” became “${says}”.`} ${call!.why(says,lastLetter)}`
  :`It says “${says}”. No list of words is stored in its weights. The word was in the prompt, and the prompt was enough.`;
 const verdict=stage===0?given===2?'Both right.':given===1?'One of the two.':'Neither.':right?'Right.':'Not this time.';
 const headLabel=(role:Role)=>known?names[role]:stage===0&&!done?role===cut&&!naming?'Off':tested[role]?tested[role]===said?`Off: still “${said}”`:`Off: “${tested[role]}”`:'On':off.includes(role)?'Off':stage===0&&done&&picks.includes(role)?'Your pick':'On';
 const verdictBox=done&&<div class={`ih-verdict${right?' is-good':' is-bad'}`} role="status"><p><strong>{verdict}</strong> <span>{explain}</span></p><button type="button" class="game-btn is-primary" ref={nextButton} onClick={advance}>{stage===3?'Check it against real models':'Next'}</button></div>;
 return <div class="later-game ih-game" ref={root}>
  <GoalBar goal={result?'You took it apart.':goals[stage]!} status={result?'Done':`Part ${stage+1} / 5`} score={{value:score,max:MAX_SCORE,label:'Correct calls'}}/>
  {result?<ResultCard result={result} onReplay={replay}/>:stage<4&&<>
   {stage===0&&!done&&!naming&&<p class="ih-intro">A head is a small part that looks back at earlier letters and passes on what it finds. This model has six, in two layers. Layer 2 runs after layer 1 and can use what it found.</p>}
   {stage===3&&!done&&<div class="ih-setup">
    <div class="ih-presets" role="group" aria-label="Pick a made-up word">{madeUp.map(w=><button type="button" class="game-btn" aria-pressed={word===w} onClick={()=>{touch();setWord(w);}}><span translate={false}>{w}</span></button>)}</div>
    <label class="ih-type">Or invent one, 3 or 4 letters<input type="text" value={word} maxLength={4} autocapitalize="none" autocomplete="off" spellcheck={false} dir="ltr" onInput={e=>{touch();const value=clean(e.currentTarget.value,4);e.currentTarget.value=value;setWord(value);}}/></label>
   </div>}
   <p class="ih-question" ref={ask} tabIndex={-1}>{question}</p>
   <div class={`ih-stage${stage===3?' is-wide':''}`}>
    <div class="ih-main">
     {prompt?<InductionBoard {...board}/>:<p class="ih-empty">Type a letter to start.</p>}
     {(stage===0||stage===2)&&prompt&&<ol class="ih-odds" aria-label="Its three likeliest next letters">{now.next.slice(0,3).map(({letter,p})=><li><b translate={false}>{letter}</b><span class="game-meter-track"><span class="game-meter-fill" style={`--value:${p}`}></span></span><span dir="ltr">{p<.01?'<1%':`${Math.round(p*100)}%`}</span></li>)}</ol>}
     {stage===1&&verdictBox}
    </div>
    {stage!==3&&<div class="ih-heads" role="group" aria-label="Attention heads">{([1,2] as const).map(layer=><div class="ih-layer"><p>{layer===1?'Layer 1 reads the letters':'Layer 2 also reads what layer 1 added'}</p><div>{game.order[layer].map(role=>{
     const isOff=off.includes(role)&&(stage!==0||!naming),live=stage===0&&!done,focus=stage===1?role===lookRole:stage===2&&role===call!.cut;
     const body=<><b>{code(role)}</b><span>{headLabel(role)}</span></>;
     const kind=`ih-head${isOff?' is-off':''}${focus?' is-asked':''}`;
     return live?<button type="button" class={kind} aria-pressed={naming?picks.includes(role):isOff} disabled={!caseOk} onClick={()=>naming?pick(role):tryCut(role)}>{body}</button>
      :<div class={`${kind}${done&&stage===0&&(role==='previous'||role==='induction')?' is-key':''}`}>{body}</div>;})}</div></div>)}</div>}
   </div>
   {stage===0&&!done&&<div class="ih-actions">
    {!caseOk?<p class="ih-line" role="status">{whyNot(text)}</p>:naming?<><button type="button" class="game-btn is-primary" disabled={picks.length!==2} onClick={nameThem}>Lock in these two</button><button type="button" class="game-btn" onClick={()=>{setNaming(false);setPicks([]);}}>Keep testing</button></>
     :<><p class="ih-line" role="status">{cut?says===said?`${code(cut)} is off. Still “${says}”.`:`${code(cut)} is off. “${said}” became “${says}”.`:'All six heads are on.'}</p><button type="button" class="game-btn is-primary" disabled={!Object.keys(tested).length} onClick={()=>{setCut(null);setNaming(true);}}>Name the two heads</button></>}
   </div>}
   {stage===0&&!done&&!naming&&<div class="ih-setup">
    <div class="ih-presets" role="group" aria-label="Pick what it reads">{presets.map(p=><button type="button" class="game-btn" aria-pressed={text===p} onClick={()=>changeText(p)}><span translate={false}>{p}</span></button>)}</div>
    <label class="ih-type">Or type your own<input type="text" value={text} maxLength={MAX_TYPED} autocapitalize="none" autocomplete="off" spellcheck={false} dir="ltr" onInput={e=>{const value=clean(e.currentTarget.value,MAX_TYPED);e.currentTarget.value=value;changeText(value);}}/></label>
   </div>}
   {stage===2&&!done&&<div class="game-choices" role="group" aria-label="Your call">
    {[`Still “${said}”`,'It changes'].map((label,i)=><button type="button" onClick={()=>{const changes=answer(prompt,[call!.cut])!==said,ok=changes===(i===1);settle(i,ok?1:0,ok);}}>{label}</button>)}</div>}
   {stage===3&&!done&&(wordFits(word)?<div class="game-choices" role="group" aria-label="Your call">
    {[[word.at(-1)!,`“${word.at(-1)}”. It finishes the word.`],[habit,`“${habit}”. It has only letter habits to go on.`]].map(([letter,label],i)=><button type="button" onClick={()=>{const ok=letter===said;settle(i,ok?1:0,ok);}}>{label}</button>)}</div>
    :<p class="ih-line" role="status">Use 3 or 4 different letters, and avoid an ending that letter habits would guess anyway.</p>)}
   {stage!==1&&verdictBox}
  </>}
  {stage===4&&!result&&<div class="ih-real">
   <p class="ih-question" ref={ask} tabIndex={-1}>We built this circuit by hand. Researchers found the same one in models that had trained on ordinary text.</p>
   <InductionEvidence/>
   <p class="ih-limits">The two happened together. In small attention-only models, switching these heads off took away most in-context learning. For the large models the evidence is only correlation, and a 2025 study of 12 models found that few-shot learning leans mainly on another kind, function vector heads, most of all in the larger ones.</p>
   <button type="button" class="game-btn is-primary" onClick={finish}>See my result</button>
  </div>}
  <p class="toy-note">We set these weights by hand to show a circuit researchers found in trained models. Learned heads are messier, and real models also have other layers between them.</p>
 </div>;
}
