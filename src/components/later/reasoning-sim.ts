export type Op={label:string;kind:'+'|'×'|'−';by:number};
const op=(label:string):Op=>({label,kind:label[0] as Op['kind'],by:Number(label.slice(1))});
export const applyOp=(value:number,o:Op)=>o.kind==='+'?value+o.by:o.kind==='×'?value*o.by:value-o.by;
// Exactly one sequence of moves lands on the target.
export const puzzle={start:3,target:19,moves:3,ops:['+4','×3','−2'].map(op)};
export type Puzzle=typeof puzzle;
/** A state in the tree is the row of move numbers that leads to it: '' is the start, '02' is move 0 then move 2. */
export const valueAt=(p:Puzzle,key:string)=>[...key].reduce((v,i)=>applyOp(v,p.ops[+i]!),p.start);
export const treeSize=(p:Puzzle)=>(p.ops.length**(p.moves+1)-1)/(p.ops.length-1);
export function allStates(p:Puzzle):string[]{
 const keys=[''];
 for(let at=0;at<keys.length;at++)if(keys[at]!.length<p.moves)p.ops.forEach((_,i)=>keys.push(keys[at]!+i));
 return keys;
}
export const solutions=(p:Puzzle)=>allStates(p).filter(k=>k.length===p.moves&&valueAt(p,k)===p.target);
/** How many states a blind depth-first search opens, in button order, up to its first hit. */
export function depthFirst(p:Puzzle):number{
 let opened=0;
 const visit=(key:string):boolean=>{opened++;return key.length===p.moves?valueAt(p,key)===p.target:p.ops.some((_,i)=>visit(key+i));};
 visit('');return opened;
}
/** Horizontal place of a state, 0 to 1: the middle of the finished paths below it. */
export function placeOf(p:Puzzle,key:string){
 let low=0,width=1;
 for(const i of key){width/=p.ops.length;low+=width*+i;}
 return low+width/2;
}

// Two exam questions for a made-up model. `rates` is how often one attempt gives each answer; the first answer is right.
export type Question={name:string;text:string;answers:string[];rates:number[]};
export const questions:Question[]=[
 {name:'Usually gets it',text:'What is 17 × 12?',answers:['204','210','96','17'],rates:[.55,.2,.15,.1]},
 {name:'Usually falls for a trap',text:'Lily pads double their area every day. They cover the whole pond on day 48. On which day did they cover half of it?',answers:['47','24','46','12'],rates:[.2,.45,.2,.15]}
];
export const TRIES=[1,4,16,64] as const;
// A fixed random sequence, so buying more attempts adds to the same pile and every player sees the same draw.
function mulberry(seed:number){
 return ()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
}
/** Which answer each of the first `n` attempts gave, as indexes into `answers`. */
export function attempts(q:number,n:number):number[]{
 const random=mulberry(20240912+q*7),{rates}=questions[q]!;
 return Array.from({length:n},()=>{let r=random();const i=rates.findIndex(rate=>(r-=rate)<0);return i<0?rates.length-1:i;});
}
export const tally=(q:number,n:number)=>attempts(q,n).reduce((c,i)=>{c[i]!++;return c;},questions[q]!.answers.map(()=>0));
/** Voting takes the most common answer and cannot tell whether it is right. A tie goes to the answer that came first. */
export function vote(q:number,n:number):number{
 const counts=tally(q,n),top=Math.max(...counts);
 return attempts(q,n).find(i=>counts[i]===top)!;
}
/** A checker that knows the answer needs one right attempt anywhere in the pile. */
export const checker=(q:number,n:number)=>attempts(q,n).includes(0);

// Learning from rewards for the final answer. The model, its three ways of working and their slips are ours. The update
// compares each reward with the group's average and spread, as equation 3 of the DeepSeek-R1 paper does.
export const SUM={a:6,b:7,c:5},KEY=SUM.a*SUM.b+SUM.c;
export const ways=[{name:'Guess at once',lines:1},{name:'Work out the steps',lines:3},{name:'Work it out, then check',lines:5}] as const;
export const GROUP=8,ROUNDS=60,FIRST_SHARES=[.6,.3,.1];
type Random=()=>number;
const pick=(list:readonly number[],random:Random)=>list[Math.floor(random()*list.length)]!;
/** The final answer of one attempt. A guess is off more often than not, each written step slips now and then, and a check catches most slips. */
export function attemptBy(way:number,random:Random):number{
 if(way===0)return random()<.3?KEY:KEY+pick([-12,-10,-7,-3,2,5,8,10],random);
 const work=()=>{const product=SUM.a*SUM.b+(random()<.22?pick([-SUM.b,SUM.b,-10,10],random):0);return product+SUM.c+(random()<.18?pick([-10,-1,1,10],random):0);};
 const first=work();return way===2&&first!==KEY&&random()<.85?work():first;
}
const sharesOf=(scores:number[])=>{const e=scores.map(Math.exp),sum=e.reduce((a,b)=>a+b);return e.map(v=>v/sum);};
const draw=(shares:number[],random:Random)=>{let r=random();const i=shares.findIndex(v=>(r-=v)<0);return i<0?shares.length-1:i;};
export type Attempt={way:number;answer:number};
const group=(shares:number[],size:number,random:Random):Attempt[]=>Array.from({length:size},()=>{const way=draw(shares,random);return {way,answer:attemptBy(way,random)};});
export const firstGroup=():Attempt[]=>group(FIRST_SHARES,GROUP,mulberry(206));
/** Fixed draws, so every player sees one run. Over 300 other runs, checking came out on top in all but a few. Each way's share after every round: the start, the player's own rewards, then a rule that rewards right answers and nothing else. */
export function learnFrom(marks:readonly boolean[]):number[][]{
 const random=mulberry(2503),history=[FIRST_SHARES];let scores=FIRST_SHARES.map(Math.log);
 for(let round=0;round<ROUNDS;round++){
  const shares=sharesOf(scores),list=round?group(shares,16,random):firstGroup(),pay=list.map((a,i)=>round?Number(a.answer===KEY):Number(!!marks[i]));
  const mean=pay.reduce((a,b)=>a+b)/pay.length,spread=Math.sqrt(pay.reduce((a,b)=>a+(b-mean)**2,0)/pay.length);
  if(spread)scores=scores.map((v,way)=>v+list.reduce((sum,a,i)=>sum+(pay[i]!-mean)/spread*(Number(a.way===way)-shares[way]!),0)/list.length);
  history.push(sharesOf(scores));
 }
 return history;
}
export const linesPer=(shares:readonly number[])=>shares.reduce((sum,v,i)=>sum+v*ways[i]!.lines,0);

// AIME 2024, percent solved, from OpenAI's "Learning to reason with LLMs", 12 September 2024.
export const aime={gpt4o:12,one:74,consensus:83,rerank:93} as const;
export const guessPoints=(guess:number,truth:number)=>Math.max(0,20-2*Math.abs(guess-truth));
export const reasoningStars=(points:number):0|1|2|3=>points>=85?3:points>=60?2:points>=20?1:0;
