import {useMemo,useState} from 'preact/hooks';
import {sentenceWords} from '../../lib/my-sentence';
import SentenceBox,{useSentence} from '../sentence/SentenceBox';
import {W1,W2,withWords} from '../sentence/words';
import {closeness} from './vector-game';
import type {VectorData} from './parse-vectors';
import {spaceAround,unit} from './vector-space';
import VectorMap from './VectorMap';
export default function SentenceMap({data,onPlay}:{data:VectorData|null;onPlay:()=>void}){
 const [sentence,setSentence]=useSentence(),[picked,setPicked]=useState<string>(),[hot,setHot]=useState<number>();
 const words=sentenceWords(sentence.text),known=[...new Set(words.map(w=>w.key))].filter(w=>data?.index.has(w)),missing=data?[...new Set(words.filter(w=>!data.index.has(w.key)).map(w=>w.shown))]:[];
 // Start from a word with something to say: the longest one.
 const centre=picked&&known.includes(picked)?picked:[...known].sort((a,b)=>b.length-a.length)[0];
 const space=useMemo(()=>data&&centre?spaceAround(data,unit(data,data.index.get(centre)!)):null,[data,centre]);
 const others=space&&data?known.filter(w=>w!==centre).map(w=>data.index.get(w)!).sort((a,b)=>space.sims[b]!-space.sims[a]!):[];
 return <section class="vector-part" aria-labelledby="vsentence-title">
  <h3 id="vsentence-title">Put your own sentence on the map</h3>
  <p>Write one sentence and keep it. The tokens chapter cuts it up, and the Transformer chapter lets its words look at each other.</p>
  <SentenceBox id="vector-sentence" sentence={sentence} saved="Saved. It will be waiting in the later chapters." onChange={next=>{onPlay();setPicked(undefined);setSentence(next);}}/>
  {data&&<div class="vector-split">
   <div>
    <p class="vector-label" id="vsentence-pick">Tap a word to stand on it</p>
    <div class="vsentence-words" dir="ltr" role="group" aria-labelledby="vsentence-pick">{words.map(w=>data.index.has(w.key)?<button type="button" class="game-btn" aria-pressed={w.key===centre} translate={false} onPointerEnter={()=>setHot(data.index.get(w.key))} onPointerLeave={()=>setHot(undefined)} onClick={()=>{onPlay();setPicked(w.key);}}>{w.shown}</button>:<span class="vsentence-missing"><s translate={false}>{w.shown}</s> no vector</span>)}</div>
    {centre&&others.length>0&&<p>{withWords(`From “${W1}”, the closest word in the sentence is “${W2}”, at ${closeness(space!.sims[others[0]!]!)}.`,centre,data.words[others[0]!]!)}</p>}
    {!centre&&<p>None of these words is in the list, so there is nothing to draw.</p>}
    {missing.length>0&&<p class="vector-key">This list stops at 5,006 common words. Outside it a word has no numbers at all, and every 2013 model had an edge like this somewhere.</p>}
   </div>
   {space&&centre&&<VectorMap data={data} space={space} centre={centre} hot={hot} onHot={setHot} label="Map of the sentence, centred on the chosen word" points={others.map(i=>({i}))}/>}
  </div>}
 </section>;
}
