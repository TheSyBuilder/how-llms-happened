import '../../i18n/preact';
import '../../styles/games/word-vectors.css';
import type {ComponentChildren} from 'preact';
import {useEffect,useMemo,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {markPlayed} from '../../lib/progress';
import {useVectors} from '../sentence/vectors';
import {W1,withWords} from '../sentence/words';
import {closeness,dayNumber,hintRank,normalizeGuess,practiceSecretFor,rankFrom,secretFor,shareStrip,tierOf,vectorStars} from './vector-game';
import {spaceAround,unit} from './vector-space';
import SentenceMap from './SentenceMap';
import VectorMap from './VectorMap';
import WordCalculator from './WordCalculator';
const slug='word-vectors';
type Guess={word:string;rank:number;sim:number;hint:boolean};
const guessesText=(n:number)=>`${n} ${n===1?'guess':'guesses'}`;
export default function VectorToy(){
 const {data,failed,retry}=useVectors();
 const [day,setDay]=useState<number|null>(null);
 const [practice,setPractice]=useState(0);
 const [guesses,setGuesses]=useState<Guess[]>([]);
 const [input,setInput]=useState('');
 const [message,setMessage]=useState<ComponentChildren>('');
 const [gaveUp,setGaveUp]=useState(false);
 const [confirmGiveUp,setConfirmGiveUp]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 usePart(root,practice);
 const played=useRef(false),field=useRef<HTMLInputElement>(null);
 useEffect(()=>setDay(dayNumber(new Date())),[]);
 const secret=day===null?'':practice?practiceSecretFor(day,practice):secretFor(day);
 const ranking=useMemo(()=>{const i=data?.index.get(secret);return data&&i!==undefined?rankFrom(data,i):null;},[data,secret]);
 const space=useMemo(()=>{const i=data?.index.get(secret);return data&&i!==undefined?spaceAround(data,unit(data,i)):null;},[data,secret]);
 const [hot,setHot]=useState<number>();
 const solved=guesses.some(g=>g.rank===0),over=solved||gaveUp;
 const best=guesses.length?Math.min(...guesses.map(g=>g.rank)):undefined;
 const touch=()=>{if(!played.current){played.current=true;markPlayed(slug);}};
 const add=(word:string,hint:boolean)=>{
  if(!data||!ranking)return;
  const i=data.index.get(word)!,g={word,rank:ranking.rank[i]!,sim:ranking.sims[i]!,hint};
  setGuesses(list=>[...list,g]);
  setMessage(withWords(g.rank===0?`${W1}: found it.`:`${W1}: closeness ${closeness(g.sim)}, #${g.rank}.`,word));
 };
 const submit=(e:Event)=>{
  e.preventDefault();if(!data||over)return;touch();
  const word=normalizeGuess(input,w=>data.index.has(w));
  if(!word){setMessage(input.trim()?withWords(`“${W1}” is not in the ${data.words.length.toLocaleString('en')}-word list.`,input.trim()):'Type a word first.');return;}
  setInput('');
  if(guesses.some(g=>g.word===word)){setMessage(withWords(`Already guessed “${W1}”.`,word));return;}
  add(word,false);
 };
 const hint=()=>{
  if(!data||!ranking||over)return;touch();
  let r=hintRank(best,data.words.length);
  while(r>1&&guesses.some(g=>g.rank===r))r--;
  if(guesses.some(g=>g.rank===r)){setMessage('You already have its nearest neighbour. The secret is very close to it.');return;}
  add(data.words[ranking.order[r]!]!,true);
 };
 const replay=()=>{setPractice(p=>p+1);setGuesses([]);setGaveUp(false);setConfirmGiveUp(false);setMessage('');setInput('');requestAnimationFrame(()=>field.current?.focus());};
 const label=practice?'practice':`#${day??0}`;
 const strip=shareStrip(guesses.map(g=>g.rank)),n=guesses.length;
 const neighbours=ranking&&data?ranking.order.slice(1,6).map(i=>data.words[i]!).join(', '):'';
 const result:GameResult={slug,headline:solved?`Solved in ${guessesText(n)}.`:`Gave up after ${guessesText(n)}.`,detail:`The word was “${secret}”. Its nearest neighbours: ${neighbours}.`,idea:'In 2013 word2vec learned vectors like these only from which words turn up near each other.',score:{value:n,label:'Guesses'},stars:vectorStars(solved,n),...(!solved&&n===0?{completed:false}:{}),shareText:solved?`Closest word ${label}: solved in ${guessesText(n)}. ${strip}`:`Closest word ${label}: gave up after ${guessesText(n)}. ${strip}`};
 const sorted=[...guesses].sort((a,b)=>a.rank-b.rank),latest=guesses.at(-1);
 // Latest first, so it keeps its label when the map gets crowded.
 const points=data?[...latest&&latest.rank>0?[{i:data.index.get(latest.word)!,tone:'latest' as const}]:[],...sorted.filter(g=>g!==latest&&g.rank>0).map(g=>({i:data.index.get(g.word)!,...g.hint?{tone:'hint' as const}:{}})),...over&&ranking?ranking.order.slice(1,6).filter(i=>!guesses.some(g=>g.word===data.words[i])).map(i=>({i,tone:'answer' as const})):[]]:[];
 const row=(g:Guess,extra='')=><li key={g.word+extra} class={`vector-guess is-${tierOf(g.rank)}${extra}`} onPointerEnter={()=>setHot(data?.index.get(g.word))} onPointerLeave={()=>setHot(undefined)}>
  <span class="vector-word" dir="ltr" translate={false}>{g.word}</span>
  <span class="vector-close" dir="ltr">{closeness(g.sim)}</span>
  <span class="vector-rank" dir="ltr">{g.rank===0?'✓':`#${g.rank}`}</span>
  <span class="vector-bar" aria-hidden="true"><span style={`--value:${Math.max(0,g.sim)}`}/></span>
  {g.hint&&<span class="vector-hint-tag">hint</span>}
 </li>;
 return <div class="vector-game" ref={root}>
  <GoalBar goal="Find the secret word. Each guess shows how alike its numbers are to the secret’s." status={day===null?'':practice?`Practice word · ${guessesText(n)}`:`Puzzle #${day} · ${guessesText(n)}`}/>
  {over&&<ResultCard result={result} onReplay={replay}/>}
  {!over&&n===0&&<p class="vector-intro">The computer knows each word only as a list of 50 numbers, called a vector. Words used in similar ways have similar lists.</p>}
  <div class="vector-split vector-puzzle">
   <div>
    {!over&&<>
     <form class="vector-form" onSubmit={submit}>
      <label class="vector-label" for="vector-guess">Your guess</label>
      <div class="vector-entry">
       <input id="vector-guess" ref={field} type="text" dir="ltr" lang="en" autocomplete="off" autocapitalize="none" spellcheck={false} enterkeyhint="go" maxLength={24} placeholder="Type a word" value={input} disabled={!data} onInput={e=>setInput(e.currentTarget.value)}/>
       <button type="submit" class="game-btn is-primary" disabled={!data}>Guess</button>
      </div>
     </form>
     <p class="vector-message" role="status">{failed?'The word vectors did not load.':!data?'Loading 5,006 word vectors…':message}</p>
     {failed&&<button type="button" class="game-btn" onClick={retry}>Try again</button>}
     {latest&&<ol class="vector-list vector-latest" aria-hidden="true">{row(latest,' is-latest')}</ol>}
    </>}
    {!over&&<div class="vector-tools">
     <button type="button" class="game-btn" disabled={!data||best===1} onClick={hint}>Hint (counts as a guess)</button>
     {confirmGiveUp?<button type="button" class="game-btn" onClick={()=>{touch();setGaveUp(true);}}>Reveal the word</button>:<button type="button" class="game-btn" disabled={!data} onClick={()=>setConfirmGiveUp(true)}>Give up</button>}
    </div>}
   </div>
   <div class="vector-picture">
    {data&&space?<VectorMap data={data} space={space} centre={secret} hidden={!over} hot={hot} onHot={setHot} label={over?'Map of your guesses around the secret word and its nearest neighbours':`Map of your guesses around the hidden word: ${guessesText(guesses.length)}`} points={points}/>:<div class="vmap-wait"/>}
    <p class="vector-key">{over?'The five nearest words are filled in.':'The hidden word is in the middle. The rings are closeness 75, 50 and 25.'} The distance from the middle is real. The direction is not the whole story: 50 numbers have been flattened to two, so two words side by side here may be far apart.</p>
   </div>
   {guesses.length>0&&<ol class="vector-list" aria-label="Your guesses, closest first">{sorted.map(g=>row(g))}</ol>}
  </div>
  <p class="vector-key">Closeness is the cosine between two 50-number vectors, × 100. #1 is the secret’s nearest neighbour. It measures words used alike, so opposites score high too: the nearest word to “hot” is “cool”.</p>
  <p class="toy-note">Real GloVe vectors (Stanford, 2014; public domain), a close cousin of word2vec, cut to 5,006 common words and stored as small integers.</p>
  <WordCalculator data={data} onPlay={touch}/>
  <SentenceMap data={data} onPlay={touch}/>
 </div>;
}
