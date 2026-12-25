import '../../i18n/preact';
import '../../styles/games/sequence-to-sequence.css';
import {useEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {markPlayed} from '../../lib/progress';
import {factTotal,factsOf,noteSize,noteStars,packFault,readNote,scoreBack,sentences,writeNote} from './note';

type Step='pack'|'read';

/** The note as a row of up and down bars. More words make it busier, never longer. */
function Note({values,packed}:{values:number[];packed:number}) {
  const scale=2*Math.sqrt(packed||1);
  return <svg class="s2s-bars" viewBox={`0 0 ${noteSize*10} 80`} preserveAspectRatio="none" aria-hidden="true">
    <path d={`M0 40H${noteSize*10}`} class="s2s-axis"/>
    {values.map((value,i)=>{const height=Math.min(38,Math.abs(value)/scale*38);return <rect key={i} x={i*10+1.5} width="7" y={value>0?40-height:40} height={height} class={value>0?'is-up':'is-down'}/>;})}
  </svg>;
}

export default function EncoderToy() {
  const [round,setRound]=useState(0);
  const [step,setStep]=useState<Step>('pack');
  const [packed,setPacked]=useState<number[]>([]);
  const [points,setPoints]=useState(0);
  const [arrived,setArrived]=useState<number[]>([]);
  const [packs,setPacks]=useState<number[][]>([]);
  const [done,setDone]=useState(false);
  const root=useRef<HTMLDivElement>(null),played=useRef(false),heading=useRef<HTMLParagraphElement>(null);
  usePart(root,round);
  useEffect(()=>{if(step==='read')heading.current?.focus({preventScroll:true});},[step]);
  const touch=()=>{if(!played.current){played.current=true;markPlayed('sequence-to-sequence');}};
  const sentence=sentences[round]!,facts=factsOf(sentence),last=round===sentences.length-1;
  const back=readNote(sentence,packed),score=scoreBack(back);
  const flip=(list:number[],place:number)=>list.includes(place)?list.filter(item=>item!==place):[...list,place];
  const tap=(place:number)=>{touch();setPacked(list=>flip(list,place));};
  const read=()=>{touch();setStep('read');setPoints(total=>total+score.points);setArrived(list=>[...list,score.arrived]);setPacks(list=>[...list,packed]);};
  const next=()=>{if(last){setDone(true);return;}setRound(r=>r+1);setPacked([]);setStep('pack');};
  const replay=()=>{setRound(0);setStep('pack');setPacked([]);setPoints(0);setArrived([]);setPacks([]);setDone(false);};
  const kept=arrived.reduce((sum,n)=>sum+n,0);
  const tally=`${arrived[0]} of 4 words arrived, then ${arrived[1]} of 7, then ${arrived[2]} of 16.`,fault=packFault(packs);
  const result:GameResult={
    slug:'sequence-to-sequence',
    headline:`${kept} of ${factTotal} words survived a note that never grew.`,
    detail:arrived.length<3?'':noteStars(points)>0
      ?`You left room by trusting the reader to guess: ${tally}`
      :fault==='few'?`You packed too few words for the reader to guess the rest: ${tally}`
      :fault==='many'?`You packed too many words, and their marks ran into each other: ${tally}`
      :`You packed words the reader could guess and left out ones it could not: ${tally}`,
    idea:'The 2014 network also read a whole sentence into one note and wrote the translation from it. Its note held thousands of numbers, and its scores held up to about 35 words.',
    score:{value:points,max:factTotal,label:'Points'},
    stars:noteStars(points),
    shareText:`I squeezed three sentences through one ${noteSize}-number note and ${kept} of ${factTotal} words came out the other side. What would you leave out?`,
  };
  const gaps=facts.length-score.arrived-score.wrong;
  const instruction=step==='pack'?'Tap the words to put in the note. The reader fills gaps with what usually goes together.':score.wrong===0?`${score.arrived} of ${facts.length} words arrived, and none came out wrong.`:`${score.arrived} of ${facts.length} words arrived, and ${score.wrong} came out wrong.`;
  const smudged=back.some(item=>item.from==='note'&&!item.right),guessed=back.some(item=>item.from==='habit'&&!item.right);
  let place=-1;
  return <div class="s2s-game" ref={root}>
    <GoalBar goal="Get three sentences through one note of fixed size. A right word earns a point, and a wrong one loses it." status={done?'Finished':`Sentence ${round+1} / ${sentences.length} · ${sentence.words} words`} score={{value:points,max:factTotal,label:'Points'}}/>
    {done?<ResultCard result={result} onReplay={replay}/>:<>
      <p class="s2s-step" tabIndex={-1} ref={heading} aria-live="polite">{instruction}</p>
      <div class={`s2s-sentence is-${step}`} role="group" aria-label="Words to pack" dir="ltr" lang="en">
        {sentence.parts.map((part,i)=>{
          if(typeof part==='string')return <span key={i} translate={false}>{part}</span>;
          place++;const at=place;
          return <button type="button" key={i} translate={false} class={packed.includes(at)?'is-packed':''} aria-pressed={packed.includes(at)} disabled={step==='read'} onClick={()=>tap(at)}>{part.word}</button>;
        })}
      </div>
      <div class="s2s-note" role="img" aria-label={`The note: ${noteSize} numbers holding ${packed.length===1?'1 word':`${packed.length} words`}`}>
        <Note values={writeNote(sentence,packed)} packed={packed.length}/>
        <p><span>{`The note: always ${noteSize} numbers`}</span><b>{packed.length===1?'1 word inside':`${packed.length} words inside`}</b></p>
      </div>
      {step==='read'&&<div class="s2s-rebuilt">
        <p class="s2s-label">The reader writes</p>
        <p class="s2s-line" dir="ltr" lang="en">{(()=>{let at=-1;return sentence.parts.map((part,i)=>{
          if(typeof part==='string')return <span key={i} translate={false}>{part} </span>;
          const item=back[++at]!,kind=!item.word?'is-lost':!item.right?'is-wrong':item.from==='note'?'is-note':'is-guess';
          return <span key={i} class={`s2s-word ${kind}`} translate={false}>{item.word??'…'}{!item.right&&<small>{part.word}</small>}</span>;
        });})()}</p>
        <ul class="s2s-key"><li><span class="s2s-word is-note">read from the note</span></li><li><span class="s2s-word is-guess">guessed right</span></li><li><span class="s2s-word is-wrong">wrong</span></li><li><span class="s2s-word is-lost">missing</span></li></ul>
        <p class="s2s-why">{smudged&&<><span>{`You packed ${packed.length} words into ${noteSize} numbers, so their marks ran into each other and some came out wrong. Leave out what the reader can guess.`}</span> </>}{guessed&&<><span>The reader filled what gaps it could with the usual words, and those are not always right.</span> </>}{gaps>0&&<span>Whatever is missing was left out of the note, and nothing in the sentence gave it away.</span>}{!smudged&&!guessed&&gaps===0&&<span>The note was clear enough to read, and the reader guessed the rest.</span>}</p>
      </div>}
      <div class="s2s-actions">
        {step==='pack'?<><button type="button" class="game-btn is-primary" disabled={!packed.length} onClick={read}>Read the note</button><button type="button" class="game-btn" onClick={()=>{touch();setPacked(packed.length===facts.length?[]:facts.map((_,i)=>i));}}>{packed.length===facts.length?'Empty the note':'Pack every word'}</button></>
          :<button type="button" class="game-btn is-primary" onClick={next}>{last?'See my score':'Next sentence'}</button>}
      </div>
      <p class="toy-note">{`A toy: each word is a random pattern added into the same ${noteSize} numbers, and the reader’s habits are hand-written. The 2014 network learned its own code, used thousands of numbers and held up to about 35 words.`}</p>
    </>}
  </div>;
}
