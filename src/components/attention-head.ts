// One real attention step on a sentence. The word vectors are GloVe's. The projections are fixed by the rules below,
// not trained, so that each number in a query or a key has a name a reader can check.
import type {VectorData} from './early/parse-vectors';

/** The eight numbers of a key: how much a word's vector points towards the average of each group of words. */
export const KINDS=[
 {label:'people',words:'man woman mother father son daughter boy girl king queen friend child'},
 {label:'animals',words:'dog cat horse bird fish sheep animal'},
 {label:'food',words:'bread cheese milk meat rice soup fruit wine'},
 {label:'nature',words:'river lake sea mountain valley forest beach'},
 {label:'town',words:'street house building school church hotel road'},
 {label:'money',words:'money bank price market tax credit cost'},
 {label:'doing',words:'went came gave took ran watched turned eat sleep read play'},
 {label:'feeling',words:'happy sad angry tired afraid hungry love'},
] as const;
const PEOPLE=0,ANIMALS=1,FOOD=2,NATURE=3,TOWN=4,DOING=6;
/** Head 2: which kinds (values) a word of each kind (index) asks for. Head 1 asks for its own kind. */
export const PARTNERS:readonly (readonly number[])[]=[[DOING],[DOING],[DOING],[TOWN],[NATURE],[PEOPLE],[PEOPLE,ANIMALS,FOOD],[PEOPLE,ANIMALS]];
/** Both projections multiply by this, so the shares are neither flat nor all on one word. */
export const GAIN=5;
/** Position: a sine and a cosine at two speeds, as in the paper, in four slots of their own. */
export const WAVES=[.5,.25] as const,POSITION_GAIN=1.75;
export const WIDTH=KINDS.length+2*WAVES.length;   // the length of a query or a key, dₖ = 12
export const POSITION_LABELS=[1,2,3,4].map(n=>`place ${n}`);

/** The 8 × 50 projection: each group's average, minus the average of all groups, with the direction every word shares removed. */
export function projection(data:VectorData):Float64Array[]{
 const {dim,words,vectors,norms}=data,common=new Float64Array(dim);
 const at=(i:number,k:number)=>vectors[i*dim+k]!/norms[i]!;
 for(let i=0;i<words.length;i++)for(let k=0;k<dim;k++)common[k]=common[k]!+at(i,k);
 const scale=(v:Float64Array)=>{const n=Math.sqrt(v.reduce((s,x)=>s+x*x,0))||1;return v.map(x=>x/n);};
 const shared=scale(common);
 const rows=KINDS.map(kind=>{const row=new Float64Array(dim);const group=kind.words.split(' ');for(const word of group){const i=data.index.get(word)!;for(let k=0;k<dim;k++)row[k]=row[k]!+at(i,k)/group.length;}return row;});
 const mean=new Float64Array(dim).map((_,k)=>rows.reduce((s,row)=>s+row[k]!,0)/rows.length);
 return rows.map(row=>{const v=row.map((x,k)=>x-mean[k]!),along=v.reduce((s,x,k)=>s+x*shared[k]!,0);return scale(v.map((x,k)=>x-along*shared[k]!));});
}
/** A word's eight kind numbers, each a cosine between -1 and 1. */
export function kindsOf(data:VectorData,rows:readonly Float64Array[],i:number):number[]{
 return rows.map(row=>{let s=0;for(let k=0;k<data.dim;k++)s+=row[k]!*data.vectors[i*data.dim+k]!;return s/data.norms[i]!;});
}

export type Scene={words:string[];kinds:number[][];head:1|2;causal:boolean;position:boolean};
export type Reading={queries:number[][];keys:number[][];scores:number[][];scaled:number[][];shares:number[][];outputs:number[][]};
export function placeOf(i:number):number[]{return WAVES.flatMap(speed=>[POSITION_GAIN*Math.sin(speed*i),POSITION_GAIN*Math.cos(speed*i)]);}
const partner=(kinds:readonly number[])=>{const out=new Array<number>(KINDS.length).fill(0);PARTNERS.forEach((asked,own)=>asked.forEach(kind=>{out[kind]!+=kinds[own]!;}));return out;};
/** Attention(Q, K, V) = softmax(QKᵀ / √dₖ + mask) V, one row per word. */
export function attend({kinds,head,causal,position}:Scene):Reading{
 const place=(i:number)=>position?placeOf(i):[0,0,0,0];
 const queries=kinds.map((own,i)=>[...(head===1?own:partner(own)).map(x=>x*GAIN),...place(i)]);
 const keys=kinds.map((own,i)=>[...own.map(x=>x*GAIN),...place(i)]);
 const scores=queries.map(q=>keys.map(k=>q.reduce((s,x,d)=>s+x*k[d]!,0)));
 const scaled=scores.map(row=>row.map(s=>s/Math.sqrt(WIDTH)));
 const shares=scaled.map((row,i)=>{
  const open=row.map((s,j)=>causal&&j>i?-Infinity:s),peak=Math.max(...open),e=open.map(s=>Math.exp(s-peak)),sum=e.reduce((a,b)=>a+b,0);
  return e.map(x=>x/sum);
 });
 const outputs=shares.map(row=>KINDS.map((_,d)=>row.reduce((s,share,j)=>s+share*kinds[j]![d]!,0)));
 return {queries,keys,scores,scaled,shares,outputs};
}

const TIE=1e-6;
/** The other word or words with the biggest share. Copies of the looking word are left out: they always match it. */
export function topOthers(shares:readonly number[],from:number,words:readonly string[]):number[]{
 const others=shares.map((share,j)=>j!==from&&words[j]!==words[from]?share:-1),best=Math.max(...others);
 return others.flatMap((share,j)=>share>=0&&best-share<TIE?[j]:[]);
}
/** How far the winner is ahead of the next different word: a clear gap makes a fair question. */
function lead(shares:readonly number[],from:number,words:readonly string[]){
 const top=topOthers(shares,from,words),rest=shares.filter((_,j)=>j!==from&&words[j]!==words[from]&&!top.includes(j));
 return top.length?shares[top[0]!]!-Math.max(0,...rest):-1;
}
const size=(v:readonly number[])=>Math.sqrt(v.reduce((s,x)=>s+x*x,0));
/** The kind that adds most to a score. */
export function bestKind(reading:Reading,from:number,to:number):string{
 const parts=KINDS.map((_,d)=>reading.queries[from]![d]!*reading.keys[to]![d]!);
 return KINDS[parts.indexOf(Math.max(...parts))]!.label;
}

export type RoundId='match'|'future'|'swap'|'place'|'change'|'partner';
export type Trend='more'|'less'|'same';
export type Round={
 id:RoundId;from:number;
 before:Scene;          // on the board while the visitor decides
 after:Scene;           // on the board after the reveal
 hide:boolean;          // the shares are covered until the reveal
 answers:(number|Trend)[];
 watch?:number;         // the word whose share is asked about, by its place before the change
 other?:number;         // the word it trades places with
 options?:{word:string;kinds:number[];share:number}[];
};
/** Words the visitor may be offered as a replacement. All are in the list. */
export const POOL='wolf horse doctor sister bread soup lake forest street school money market happy angry sleep ran'.split(' ');
const swapped=<T,>(list:readonly T[],a:number,b:number)=>{const next=[...list];next[a]=list[b]!;next[b]=list[a]!;return next;};
export const swapWords=(scene:Scene,a:number,b:number):Scene=>({...scene,words:swapped(scene.words,a,b),kinds:swapped(scene.kinds,a,b)});
export const replaceWord=(scene:Scene,at:number,word:string,kinds:number[]):Scene=>({...scene,words:scene.words.map((w,i)=>i===at?word:w),kinds:scene.kinds.map((k,i)=>i===at?kinds:k)});
export const MIN_WORDS=4;
/** Enough different words to ask about. */
export const playable=(words:readonly string[])=>new Set(words).size>=MIN_WORDS;

/** Six questions about this sentence, each chosen where the real numbers give a clear answer. */
export function buildRounds(words:string[],kinds:number[][],kindsFor:(word:string)=>number[]):Round[]{
 const base:Scene={words,kinds,head:1,causal:false,position:false},open=attend(base);
 const all=words.map((_,i)=>i),weight=(i:number)=>size(kinds[i]!);
 const used=new Map<number,number>();
 const pick=(score:(i:number)=>number,from=all)=>{
  const best=from.map(i=>({i,s:score(i)/(1+(used.get(i)??0))})).sort((a,b)=>b.s-a.s)[0]!.i;
  used.set(best,(used.get(best)??0)+1);return best;
 };
 const top=(i:number)=>topOthers(open.shares[i]!,i,words);
 // Words with strong kinds make better questions than "the" or "every", both as the reader and as the answer.
 const strong=(i:number)=>weight(i)*(weight(i)<.45?.2:1);
 const clear=(i:number,answers:number[])=>strong(i)*Math.min(...answers.map(strong));

 const a=pick(i=>lead(open.shares[i]!,i,words)*clear(i,top(i)));
 const match:Round={id:'match',from:a,before:base,after:base,hide:true,answers:top(a)};

 const masked:Scene={...base,causal:true},blind=attend(masked);
 const sees=(i:number)=>new Set(words.slice(0,i).filter(w=>w!==words[i])).size;
 const seen=(i:number)=>topOthers(blind.shares[i]!.map((s,j)=>j>i?-1:s),i,words);
 // Best when the old winner is now hidden, and at least two different words are left to choose from.
 const b=pick(i=>(sees(i)>1?1:.01)*(top(i).every(j=>j>i)?1:.02)*(lead(blind.shares[i]!,i,words)>.015?1:.1)*(.02+lead(blind.shares[i]!,i,words))*clear(i,seen(i)),all.filter(i=>sees(i)>0));
 const future:Round={id:'future',from:b,before:masked,after:masked,hide:true,answers:seen(b)};

 // The same swap twice: once with no positions, once with them. Pick the one that positions change most.
 const placed:Scene={...base,position:true},near=attend(placed);
 let swap={from:a,watch:all.find(i=>i!==a)!,other:all.filter(i=>i!==a)[1]!,change:0,worth:0};
 for(const from of all)for(const watch of top(from))for(const other of all){
  if(other===from||other===watch||words[other]===words[watch]||words[other]===words[from])continue;
  const change=attend(swapWords(placed,watch,other)).shares[from]![other]!-near.shares[from]![watch]!;
  const worth=Math.abs(change)*clear(from,[watch]);
  if(worth>swap.worth)swap={from,watch,other,change,worth};
 }
 const {from,watch,other,change}=swap;
 const still:Round={id:'swap',from,before:base,after:swapWords(base,watch,other),hide:false,answers:['same'],watch,other};
 const moved:Round={id:'place',from,before:placed,after:swapWords(placed,watch,other),hide:false,answers:[Math.abs(change)<.0005?'same':change>0?'more':'less'],watch,other};

 const c=pick(i=>weight(i)*(top(i).length===1?1:.5)*(kinds[i]!.some(x=>x>.4)?1:.3));
 const seat=top(c)[0]!;
 const offers=POOL.filter(word=>!words.includes(word)).map(word=>{const own=kindsFor(word);return {word,kinds:own,share:attend(replaceWord(base,seat,word,own)).shares[c]![seat]!};}).sort((x,y)=>y.share-x.share);
 // The best one, then two from the bottom half of the list, so the three are easy to tell apart by meaning.
 const options=[offers[0]!,offers[Math.floor(offers.length*.55)]!,offers[offers.length-1]!].sort((x,y)=>x.word.localeCompare(y.word));
 const best=options.findIndex(o=>o.word===offers[0]!.word);
 const changed:Round={id:'change',from:c,before:base,after:replaceWord(base,seat,options[best]!.word,options[best]!.kinds),hide:false,answers:[best],watch:seat,options};

 const second:Scene={...base,head:2},reads=attend(second);
 // This head was built around people, animals and doing words, so ask one of those when the sentence has any.
 const asks=(i:number)=>Math.max(.05,kinds[i]![PEOPLE]!,kinds[i]![ANIMALS]!,kinds[i]![DOING]!);
 const others=(i:number)=>topOthers(reads.shares[i]!,i,words);
 const d=pick(i=>lead(reads.shares[i]!,i,words)*clear(i,others(i))*asks(i));
 const partners:Round={id:'partner',from:d,before:second,after:second,hide:true,answers:others(d)};
 return [match,future,still,moved,changed,partners];
}
export const headStars=(right:number):0|1|2|3=>right>=6?3:right>=4?2:right>=2?1:0;
/** The last line of the game: one line about how the visitor did. */
export function headEnding(right:number):string{
 if(right===6)return 'You called every move, even the swap that changed nothing until places were added.';
 if(right>=3)return 'You called at least half of the moves. The rule behind all of them: a word gives most to the word whose offer best fits what it asks for.';
 return 'Most of the moves went another way. The rule behind all of them: a word gives most to the word whose offer best fits what it asks for.';
}
