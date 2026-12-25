// The solver in the chain-of-thought game. The rule is ours: it holds one number, does the operations on one written
// line together, and each of those operations slips more often the more of them share the line.
export type Op={kind:'×'|'+'|'−';by:number};
export type Problem={question:string;start:number;ops:Op[];lines:number};
const op=(label:string):Op=>({kind:label[0] as Op['kind'],by:Number(label.slice(1))});
export const problems:Problem[]=[
 {question:'A baker fills 6 trays with 8 rolls each. She burns 5, sells 20, then bakes 12 more. How many rolls are there?',start:6,ops:['×8','−5','−20','+12'].map(op),lines:4},
 {question:'A library has 4 shelves of 9 books. It gets 7 more and lends out 15. A donation doubles what is left. Then 8 are thrown away and 14 are bought. How many books?',start:4,ops:['×9','+7','−15','×2','−8','+14'].map(op),lines:4},
];
// Chance in percent that one operation slips, by how many operations share its line.
export const SLIP=[0,3,9,16,24,34,44] as const;
export const RUNS=100;
export const label=(o:Op)=>`${o.kind}${o.by}`;
export const apply=(value:number,o:Op)=>o.kind==='×'?value*o.by:o.kind==='+'?value+o.by:value-o.by;
export const answer=(p:Problem)=>p.ops.reduce(apply,p.start);
/** Line sizes from the cuts: cuts[i] means a new line starts before operation i + 1. */
export function groups(count:number,cuts:readonly boolean[]):number[]{
 const sizes=[1];
 for(let i=1;i<count;i++)if(cuts[i-1])sizes.push(1);else sizes[sizes.length-1]!++;
 return sizes;
}
export const chance=(sizes:readonly number[])=>sizes.reduce((all,m)=>all*(1-SLIP[m]!/100)**m,1);
/** The best chance any split into at most `lines` lines can reach. */
export function bestChance(count:number,lines:number):number{
 let best=0;
 for(let mask=0;mask<2**(count-1);mask++){
  const sizes=groups(count,Array.from({length:count-1},(_,i)=>!!(mask>>i&1)));
  if(sizes.length<=lines)best=Math.max(best,chance(sizes));
 }
 return best;
}
const slips=[-10,-3,-2,-1,1,2,3,10] as const;
/** One attempt. A slipped operation lands near its true result, and everything after it works from the wrong number. */
export function attempt(p:Problem,sizes:readonly number[],random:()=>number):number{
 let value=p.start,at=0;
 for(const m of sizes)for(let i=0;i<m;i++){
  value=apply(value,p.ops[at++]!);
  if(random()*100<SLIP[m]!)value+=slips[Math.floor(random()*slips.length)]!;
 }
 return value;
}
export const run=(p:Problem,sizes:readonly number[],random:()=>number=Math.random)=>Array.from({length:RUNS},()=>attempt(p,sizes,random));
// Eleven columns: exactly right in the middle, then misses of 1 to 4, 5 to 8, and so on. The ends hold everything further out.
export const COLUMNS=11,MIDDLE=5;
export const column=(miss:number)=>miss===0?MIDDLE:MIDDLE+Math.sign(miss)*Math.min(MIDDLE,Math.ceil(Math.abs(miss)/4));
export function histogram(values:readonly number[],right:number):number[]{
 const counts=Array<number>(COLUMNS).fill(0);
 for(const v of values)counts[column(v-right)]!++;
 return counts;
}

// GSM8K solve rate in percent, Wei et al. 2022, Table 2: standard prompting, then chain-of-thought prompting.
// These are the three model families in the paper's Figure 4. Sizes are in billions of parameters.
export type Score={family:'LaMDA'|'GPT'|'PaLM';size:number;off:number;on:number};
export const scores:Score[]=[
 {family:'LaMDA',size:.42,off:2.6,on:.4},{family:'LaMDA',size:2,off:3.6,on:1.9},{family:'LaMDA',size:8,off:3.2,on:1.6},{family:'LaMDA',size:68,off:5.7,on:8.2},{family:'LaMDA',size:137,off:6.5,on:14.3},
 {family:'GPT',size:.35,off:2.2,on:.5},{family:'GPT',size:1.3,off:2.4,on:.5},{family:'GPT',size:6.7,off:4,on:2.4},{family:'GPT',size:175,off:15.6,on:46.9},
 {family:'PaLM',size:8,off:4.9,on:4.1},{family:'PaLM',size:62,off:9.6,on:29.9},{family:'PaLM',size:540,off:17.9,on:56.9},
];
export const small=scores.find(s=>s.family==='PaLM'&&s.size===8)!,large=scores.find(s=>s.family==='PaLM'&&s.size===540)!;

/** Up to 20 points for a guess, half a point off for each point of error. */
export const guessPoints=(guess:number,truth:number)=>Math.max(0,Math.round(20-Math.abs(guess-truth)/2));
export function splitPoints(p:Problem,sizes:readonly number[]){
 return chance(sizes)>=bestChance(p.ops.length,p.lines)-1e-9?20:sizes.length===p.lines?10:0;
}
/** What was wrong with a split, or null when no other split of these lines is better. */
export function splitFault(p:Problem,sizes:readonly number[]):{unused:number;most:number}|null{
 return splitPoints(p,sizes)===20?null:{unused:p.lines-sizes.length,most:Math.max(...sizes)};
}
export const chainStars=(points:number):0|1|2|3=>points>=80?3:points>=60?2:points>=35?1:0;
