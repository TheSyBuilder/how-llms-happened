import '../../i18n/preact';
import '../../styles/games/speech.css';
import {useEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {markPlayed} from '../../lib/progress';
import {withWords,W1} from '../sentence/words';
import {decodePhrase,decoderScore,predicted,product,speechRounds,speechStars} from './speech-game';
const slug='speech',total=speechRounds.length;
const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
// What the board shows: the sound scores, then the language scores, then their products, then how the prediction did.
const SOUND=0,LANGUAGE=1,PRODUCT=2,VERDICT=3;
const Score=({name,value,shown,best}:{name:string;value:number;shown:boolean;best?:boolean})=><div class={`speech-score${best?' is-best':''}`}><span>{name}</span><span class="speech-track"><i style={`--value:${shown?value:0}`}/></span><b dir="ltr">{shown?value.toFixed(2):'?'}</b></div>;
export default function SpeechToy(){
 const [round,setRound]=useState(0);
 const [answers,setAnswers]=useState<(0|1)[]>([]);
 const [stage,setStage]=useState(SOUND);
 const root=useRef<HTMLDivElement>(null);usePart(root,round);
 const [voice,setVoice]=useState(false);
 const played=useRef(false),nextButton=useRef<HTMLButtonElement>(null),firstChoice=useRef<HTMLButtonElement>(null);
 useEffect(()=>{setVoice(typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined');return ()=>{try{speechSynthesis.cancel();}catch{}};},[]);
 const touch=()=>{if(!played.current){played.current=true;markPlayed(slug);}};
 const speak=(text:string)=>{
  touch();if(!voice)return;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.9;speechSynthesis.speak(u);}catch{}
 };
 const finished=round>=total,current=speechRounds[Math.min(round,total-1)]!,answered=answers.length>round,judged=stage===VERDICT;
 // The sum runs in front of the player before their prediction is judged.
 useEffect(()=>{
  if(!answered||judged)return;
  if(reduced()){setStage(VERDICT);return;}
  const timer=setTimeout(()=>setStage(s=>s+1),stage===SOUND?150:900);return ()=>clearTimeout(timer);
 },[answered,judged,stage]);
 useEffect(()=>{if(answered&&judged)nextButton.current?.focus({preventScroll:true});},[answered,judged]);
 const answer=(i:0|1)=>{if(answered)return;touch();setAnswers(a=>[...a,i]);};
 const next=()=>{const n=round+1;setRound(n);setStage(SOUND);if(n<total){speak(speechRounds[n]!.sounds);requestAnimationFrame(()=>firstChoice.current?.focus({preventScroll:true}));}};
 const replay=()=>{setRound(0);setAnswers([]);setStage(SOUND);requestAnimationFrame(()=>firstChoice.current?.focus());};
 const {right:mine,mistakes}=predicted(answers),misses=total-decoderScore(true),settled=judged?round+1:round;
 const result:GameResult={slug,headline:`You predicted ${mine} of the decoder’s ${total} choices.`,detail:mistakes===misses?'You even saw its mistakes coming, because you knew it reads only two words back.':'It misses any clue more than two words back, even one that is plain to you.',idea:`The 1975 paper scored every guess twice, for the sound and for how likely the words are. Here, sound alone gets ${decoderScore(false)} of ${total} phrases right, and the two together get ${decoderScore(true)}.`,score:{value:mine,max:total,label:'Predicted'},stars:speechStars(mine,mistakes),shareText:`Wreck a nice beach, or recognize speech? I predicted ${mine}/${total} of a toy speech decoder’s choices.`};
 const picked=answers[round],lm=decodePhrase(current,true).pick,said=current.options[current.meant];
 const status=finished?`All ${total} phrases done.`:`Phrase ${round+1} / ${total} · ${predicted(answers.slice(0,settled)).right} predicted`;
 const [before,after]=current.context.split(`${current.cue} ___`) as [string,string];
 return <div class="speech-game" ref={root}>
  <GoalBar goal="You know what was said. Predict what the computer will write." status={status}/>
  {finished?<ResultCard result={result} onReplay={replay}/>:<>
   <div class="speech-said">
    <p class="speech-context"><span class="speech-label">The speaker says</span> <span lang="en" dir="ltr" translate={false}>{before}<mark class={stage>=LANGUAGE?'is-read':''}>{current.cue}</mark> <strong>{said}</strong>{after}</span></p>
    {voice&&<button type="button" class="game-btn" onClick={()=>speak(current.sounds)}><span aria-hidden="true">▶</span> Hear it</button>}
   </div>
   {round===0&&!answered&&<p class="speech-why">A decoder is the part that turns sound into words. This one also uses a trigram model, which reads two words and guesses what comes next.</p>}
   <p class="speech-ask" id="speech-ask">Which phrase will the decoder write?</p>
   <div class="speech-board" role="group" aria-labelledby="speech-ask">
    {current.options.map((o,i)=>{const option=i as 0|1;return <div class={`speech-option${stage>=PRODUCT&&lm===i?' is-pick':''}`} key={o}>
     <button type="button" ref={i===0?firstChoice:null} lang="en" dir="ltr" translate={false} disabled={answered} aria-pressed={picked===i} class={judged?(i===lm?'is-right':picked===i?'is-wrong':''):''} onClick={()=>answer(option)}>{o}</button>
     <div class="speech-sum">
      <Score name="Sound" value={current.acoustic[option]} shown/>
      <span class="speech-sign" aria-hidden="true">×</span>
      <Score name="Language" value={current.prior[option]} shown={stage>=LANGUAGE}/>
      <span class="speech-sign" aria-hidden="true">=</span>
      <Score name="Both" value={product(current,option)} shown={stage>=PRODUCT} best={stage>=PRODUCT&&lm===i}/>
     </div>
    </div>;})}
   </div>
   <p class="speech-why">{withWords(answered&&stage<LANGUAGE?'':answered?`The language score says how likely each phrase is after “${W1}”.`:`Sound says how well a phrase fits the noise. Language is hidden for now: how likely is each phrase after “${W1}”? The decoder sees no other words.`,current.cue)}</p>
   <div class="speech-reveal" role="status">{judged&&<>
    <p class="speech-verdict">{picked===lm?'You predicted it.':'It wrote the other one.'}</p>
    <p>{current.why}</p>
    <p>{lm===current.meant?'That is what the speaker said.':'That is not what the speaker said. The clue sits more than two words back, where this decoder cannot look.'}</p>
   </>}</div>
   {judged&&<button type="button" ref={nextButton} class="game-btn is-primary speech-next" onClick={next}>{round+1<total?'Next phrase':'See the score'}</button>}
  </>}
  <p class="toy-note">The sound and language scores are invented, and the voice is your browser’s. Nothing here listens.</p>
 </div>;
}
