import {useMemo,useState} from 'preact/hooks';
import {W1,withWords} from '../sentence/words';
import {closeness,normalizeGuess} from './vector-game';
import type {VectorData} from './parse-vectors';
import {calculate,spaceAround} from './vector-space';
import VectorMap from './VectorMap';
type Terms=[string,string,string];
const sums:Terms[]=[['king','man','woman'],['actor','man','woman'],['older','old','young'],['bigger','big','small']];
const emptyBox=['The first box is empty. Type a word in it.','The second box is empty. Type a word in it.','The third box is empty. Type a word in it.'];
export default function WordCalculator({data,onPlay}:{data:VectorData|null;onPlay:()=>void}){
 const [terms,setTerms]=useState<Terms>(sums[0]!),[solved,setSolved]=useState<Terms>(),[allow,setAllow]=useState(false),[note,setNote]=useState(''),[empty,setEmpty]=useState(-1);
 const [hot,setHot]=useState<number>();
 const sum=useMemo(()=>{if(!data||!solved)return null;const {point,results}=calculate(data,...solved);return {results,space:spaceAround(data,point)};},[data,solved]);
 const work=(next:Terms)=>{
  if(!data)return;onPlay();
  const blank=next.findIndex(w=>!w.trim());setEmpty(blank);
  if(blank>=0){setNote('');setSolved(undefined);return;}
  const words=next.map(w=>normalizeGuess(w,x=>data.index.has(x))),gap=words.indexOf(undefined);
  if(gap>=0){setNote(next[gap]!.trim());setSolved(undefined);return;}
  setNote('');setTerms(words as Terms);setSolved(words as Terms);
 };
 const edit=(i:number,value:string)=>{const next=[...terms] as Terms;next[i]=value;setTerms(next);setSolved(undefined);setEmpty(-1);};
 const answer=sum?.results.find(r=>allow||!r.input);
 return <section class="vector-part vcalc" aria-labelledby="vcalc-title">
  <h3 id="vcalc-title">Do sums with words</h3>
  <p>Add and subtract vectors, and you land at a new point in the space. Which word is nearest to it?</p>
  <form class="vcalc-form" dir="ltr" onSubmit={event=>{event.preventDefault();work(terms);}}>
   {terms.map((word,i)=><>{i>0&&<b aria-hidden="true">{i===1?'−':'+'}</b>}<input type="text" lang="en" autocomplete="off" autocapitalize="none" spellcheck={false} maxLength={24} aria-label={['Start with','Take away','Add'][i]} value={word} onInput={event=>edit(i,event.currentTarget.value)}/></>)}
   <button type="submit" class="game-btn is-primary" disabled={!data}>Work it out</button>
  </form>
  <div class="vcalc-sums" role="group" aria-label="Sums to try" dir="ltr">{sums.map(next=><button type="button" class="game-btn" translate={false} disabled={!data} onClick={()=>work(next)}>{`${next[0]} − ${next[1]} + ${next[2]}`}</button>)}</div>
  <p class="vector-message" role="status">{empty>=0?emptyBox[empty]:note?withWords(`“${W1}” is not in the 5,006-word list.`,note):answer?withWords(answer.input?`Nearest of all: “${W1}”, one of the words you put in. The sum hardly moved.`:allow?`Nearest of all: “${W1}”.`:`Nearest, not counting your three words: “${W1}”.`,answer.word):''}</p>
  {sum&&data&&<div class="vector-split">
   <div>
    <ol class="vector-list" aria-label="Words nearest the answer">{sum.results.slice(0,6).map(r=><li class={`vector-guess${r===answer?' is-latest':''}${r.input&&!allow?' is-barred':''}`} onPointerEnter={()=>setHot(data.index.get(r.word))} onPointerLeave={()=>setHot(undefined)}><span class="vector-word" dir="ltr" translate={false}>{r.word}</span><span class="vector-close" dir="ltr">{closeness(r.sim)}</span><span class="vector-rank">{r.input?allow?'yours':'left out':''}</span><span class="vector-bar" aria-hidden="true"><span style={`--value:${Math.max(0,r.sim)}`}/></span></li>)}</ol>
    <button type="button" class="game-btn" role="switch" aria-checked={allow} onClick={()=>setAllow(!allow)}>{allow?'Count your own words: on':'Count your own words: off'}</button>
    <p class="vector-key">The famous answers need this rule. The 2013 paper throws out the three words you typed before it looks for the nearest one. Let them back in and “king − man + woman” gives “king”.</p>
   </div>
   <div>
   <VectorMap data={data} space={sum.space} hot={hot} onHot={setHot} label="Map centred on the answer point, with the nearest words around it" points={sum.results.slice(0,6).map(r=>({i:data.index.get(r.word)!,tone:r===answer?'answer' as const:r.input?'input' as const:'hint' as const}))}/>
   <p class="vector-key">The black dot is where the sum lands. The green one is the winner.</p>
   </div>
  </div>}
 </section>;
}
