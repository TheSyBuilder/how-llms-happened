import {useRef,useState} from 'preact/hooks';
import {W1,W2,withWords} from '../sentence/words';
import {countPairs,merge,mergeAll,MERGES,NEEDED,textLength,topCount,TOY,type Entry,type Pair} from './merge-game';
const start=textLength(TOY);
/** Be the tokenizer: find the most frequent pair, merge it everywhere, repeat. */
export default function MergeGame({onTouch,onDone}:{onTouch:()=>void;onDone:()=>void}){
 const [words,setWords]=useState<readonly Entry[]>(TOY),[learned,setLearned]=useState<Pair[]>([]),[pick,setPick]=useState<string>();
 const [missed,setMissed]=useState(false),[first,setFirst]=useState(0),[note,setNote]=useState<{text:string;a:string;b:string}>();
 const box=useRef<HTMLDivElement>(null);
 const pairs=countPairs(words),chosen=pairs.find(p=>p.left+p.right===pick),over=learned.length===MERGES,passed=first>=NEEDED;
 const refocus=()=>requestAnimationFrame(()=>box.current?.querySelector<HTMLElement>('button')?.focus({preventScroll:true}));
 const join=()=>{
  if(!chosen)return;onTouch();
  const best=topCount(pairs);
  if(chosen.count<best){setMissed(true);setNote({text:`“${W1}” appears ${chosen.count} times. Another pair appears more often. Count each word as many times as it occurs.`,a:pick!,b:''});return;}
  const next=mergeAll(words,chosen),right=first+(missed?0:1),tie=pairs.find(p=>p.count===best&&p!==chosen);
  setNote({text:tie?`“${W1}” appears ${best} times, and so does “${W2}”. Either is fair; a real tokenizer settles ties by a fixed rule.`:`“${W1}” appears ${best} times, more than any other pair. It is one piece now.`,a:pick!,b:tie?tie.left+tie.right:''});
  setWords(next);setLearned([...learned,chosen]);setPick(undefined);setMissed(false);setFirst(right);
  if(learned.length+1===MERGES&&right>=NEEDED)onDone();
  refocus();
 };
 const again=()=>{setWords(TOY);setLearned([]);setPick(undefined);setMissed(false);setFirst(0);setNote(undefined);refocus();};
 const lowest=learned.reduce<string[]>((pieces,pair)=>merge(pieces,pair),[...'lowest']);
 return <div class="tok-merge" ref={box}>
  <p class="tok-hint">This is all the text you have. Find the pair of neighbours that appears most often, and glue it together everywhere. “×6” means the word occurs six times.</p>
  <ul class="tok-toy" dir="ltr" aria-label="Your text">{words.map(({count,pieces})=><li><span class="tok-times">×{count}</span><span class="tok-pieces">{pieces.map((piece,i)=>{
   const lit=chosen&&(piece===chosen.left&&pieces[i+1]===chosen.right?' is-left':piece===chosen.right&&pieces[i-1]===chosen.left?' is-right':'');
   return <span key={`${i}${piece}`} class={`tok-piece${piece.length>1?' is-joined':''}${lit||''}`} translate={false}>{piece}</span>;
  })}</span></li>)}</ul>
  <p class="tok-length">The text takes <b dir="ltr">{textLength(words)}</b> pieces{learned.length>0&&<>, down from <span dir="ltr">{start}</span></>}.</p>
  {over?<div class="tok-unseen">
   <p>Now a word that was never in your text, “lowest”. Your four merges spell it like this:</p>
   <span class="tok-pieces" dir="ltr">{lowest.map(piece=><span class={`tok-piece${piece.length>1?' is-joined':''}`} translate={false}>{piece}</span>)}</span>
   <p>{passed?`You found ${first} of ${MERGES} on the first try. Challenge cleared.`:`You found ${first} of ${MERGES} on the first try. You need ${NEEDED}.`}</p>
   <button type="button" class="game-btn" onClick={again}>{passed?'Learn it again':'Try again'}</button>
  </div>:<>
   <p class="tok-ask">{`Merge ${learned.length+1} of ${MERGES}. Which pair appears most?`}</p>
   <div class="tok-pairs" role="group" aria-label="Pairs in the text" dir="ltr">{pairs.map(({left,right})=><button type="button" aria-pressed={pick===left+right} aria-label={`${left} and ${right}`} translate={false} onClick={()=>{onTouch();setPick(left+right);}}><span>{left}</span><span>{right}</span></button>)}</div>
   <button type="button" class="game-btn is-primary" disabled={!chosen} onClick={join}>Glue it</button>
  </>}
  <p class="tok-note" role="status">{note&&withWords(note.text,note.a,note.b)}</p>
 </div>;
}
