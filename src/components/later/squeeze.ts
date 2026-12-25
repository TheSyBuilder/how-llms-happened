import type {VectorData} from '../early/parse-vectors';
export const bitChoices=[8,4,2,1] as const;
export type Bits=typeof bitChoices[number];
// Plain rounding: cut −64…64 into 2^bits equal steps and keep the middle of each. Rarer, larger numbers move to the end step.
// The shipped file already holds 8-bit whole numbers, so 8 bits means "as shipped".
export const RANGE=64;
export function squeeze(values:Int8Array,bits:Bits):Float32Array{
 const out=new Float32Array(values.length);if(bits===8){out.set(values);return out;}
 const levels=2**bits,width=2*RANGE/levels;
 for(let i=0;i<out.length;i++)out[i]=-RANGE+(Math.min(levels-1,Math.max(0,Math.floor((values[i]!+RANGE)/width)))+.5)*width;
 return out;
}
export const kilobytes=(numbers:number,bits:number)=>numbers*bits/8/1000;
// Unit-length copies, so a dot product is a cosine.
export function unit(values:Float32Array,dim:number):Float32Array{
 const out=new Float32Array(values.length);
 for(let w=0;w<values.length;w+=dim){let s=0;for(let k=0;k<dim;k++)s+=values[w+k]!**2;s=Math.sqrt(s)||1;for(let k=0;k<dim;k++)out[w+k]=values[w+k]!/s;}
 return out;
}
export function nearest(units:Float32Array,dim:number,query:ArrayLike<number>,skip:number[],count:number):number[]{
 const best:{w:number;s:number}[]=[];
 for(let w=0;w*dim<units.length;w++){
  if(skip.includes(w))continue;let s=0;for(let k=0;k<dim;k++)s+=units[w*dim+k]!*query[k]!;
  if(best.length<count||s>best[best.length-1]!.s){best.push({w,s});best.sort((a,b)=>b.s-a.s);if(best.length>count)best.pop();}
 }
 return best.map(b=>b.w);
}
export const neighbours=(units:Float32Array,dim:number,w:number,count:number)=>nearest(units,dim,units.subarray(w*dim,w*dim+dim),[w],count);
// How many of the 250,300 numbers sit in each step of two, −64 to 64.
export function histogram(values:Float32Array):number[]{
 const bins=Array<number>(64).fill(0);for(const v of values)bins[Math.min(63,Math.max(0,Math.floor((v+RANGE)/2)))]!++;return bins;
}
const groups=['dog cat horse cow sheep lion tiger bird fish chicken duck wolf bear deer mouse','bread cheese milk butter sugar salt rice soup meat beef fruit apple chocolate cake coffee wine tea beer corn','head hand arm leg foot eye ear nose mouth heart brain skin blood bone chest neck knee shoulder hair finger','doctor teacher lawyer nurse soldier engineer farmer artist writer actor singer judge scientist professor pilot','red blue green yellow black white brown purple orange pink','mother father brother sister son daughter wife husband uncle cousin grandfather grandmother','car truck bus train plane ship boat bicycle helicopter motorcycle aircraft vehicle'].map(g=>g.split(' '));
const pairs='king queen,man woman,boy girl,brother sister,father mother,son daughter,husband wife,he she,his her,actor actress,prince princess,himself herself'.split(',').map(p=>p.split(' '));
export type JobId='pairs'|'odd'|'closest';
// 1,050 odd-one-out questions, three words from one group and one from another, always in the same order.
export function oddQuestions():string[][]{
 let s=1;const random=()=>(s=s*16807%2147483647)/2147483647;
 return Array.from({length:1050},(_,i)=>{const home=groups[i%groups.length]!,away=groups[(i+1+Math.floor(random()*(groups.length-1)))%groups.length]!,pool=[...home],four:string[]=[];
  for(let k=0;k<3;k++)four.push(pool.splice(Math.floor(random()*pool.length),1)[0]!);four.push(away[Math.floor(random()*away.length)]!);return four;});
}
export const pairQuestions=()=>pairs.flatMap(a=>pairs.filter(b=>b!==a).map(b=>[...a,...b]));
// One question: the words it shows and the word that counts as right, all as places in the word list.
export type Question={ask:number[];right:number};
export function jobQuestions(job:JobId,data:VectorData,reference:Float32Array):Question[]{
 const {dim,index}=data;
 if(job==='odd')return oddQuestions().map(four=>{const ask=four.map(w=>index.get(w)!);return {ask,right:ask[3]!};});
 if(job==='pairs')return pairQuestions().map(q=>q.map(w=>index.get(w))).filter((q):q is number[]=>q.every(w=>w!==undefined)).map(q=>({ask:q.slice(0,3),right:q[3]!}));
 const list:Question[]=[];for(let w=300;w<data.words.length;w+=47)list.push({ask:[w],right:neighbours(reference,dim,w,1)[0]!});return list;
}
export function reply(job:JobId,dim:number,units:Float32Array,ask:number[]):number{
 if(job==='closest')return neighbours(units,dim,ask[0]!,1)[0]!;
 if(job==='pairs'){const [a,b,c]=ask as [number,number,number],q=new Float32Array(dim);for(let k=0;k<dim;k++)q[k]=units[b*dim+k]!-units[a*dim+k]!+units[c*dim+k]!;return nearest(units,dim,q,ask,1)[0]!;}
 let low=Infinity,pick=-1;
 for(const a of ask){let s=0;for(const b of ask)if(b!==a)for(let k=0;k<dim;k++)s+=units[a*dim+k]!*units[b*dim+k]!;if(s<low){low=s;pick=a;}}
 return pick;
}
// Marks out of the number of questions. `reference` is the 8-bit version, needed only for "closest".
export function grade(job:JobId,data:VectorData,units:Float32Array,reference:Float32Array):{right:number;asked:number}{
 const list=jobQuestions(job,data,reference);
 return {right:list.filter(q=>reply(job,data.dim,units,q.ask)===q.right).length,asked:list.length};
}
// Six questions from across the job. They pass and fail at the same sizes as the whole job, so the sample never misleads.
export const SAMPLE=6;
const samples:Record<JobId,{from:number;step:number}>={pairs:{from:0,step:18},odd:{from:1,step:173},closest:{from:4,step:16}};
export const sampleOf=(job:JobId,list:Question[]):Question[]=>Array.from({length:SAMPLE},(_,i)=>list[samples[job].from+i*samples[job].step]!);
// A version still answers when it keeps at least 85% of the 8-bit version's right answers.
export const KEEP=.85;
export const answers=(right:number,full:number)=>right>=KEEP*full;
export const smallest=(marks:Record<Bits,number>):Bits=>[...bitChoices].reverse().find(b=>answers(marks[b],marks[8]))??8;

// Totals from each model's card or, where the card rounds or leaves out the image reader, its published weight files, in billions. Every expert is stored, so the total must fit.
export type OpenModel={name:string;params:number;active?:number};
export const LIST_CHECKED='23 December 2026';
export const openModels:OpenModel[]=[
 {name:'Llama 3.2 1B',params:1.2},
 {name:'Qwen3 4B',params:4.0},
 {name:'Qwen3 8B',params:8.2},
 {name:'Qwen3 14B',params:14.8},
 {name:'Gemma 4 26B A4B',params:25.8,active:3.8},
 {name:'Gemma 4 31B',params:31.3},
 {name:'Llama 3.3 70B',params:70.6},
 {name:'gpt-oss-120b',params:116.8,active:5.1},
 {name:'DeepSeek-V4-Flash',params:284,active:13}
];
export const presets=[8,16,24,32,64,128];
export const weightGB=(billions:number,bits:number)=>billions*bits/8;
// A quarter of memory, and never less than 2 GB, stays free for the system, apps and the model's working notes.
export const usableGB=(memory:number)=>Math.max(0,memory-Math.max(2,memory*.25));
export const fits=(model:OpenModel,bits:number,memory:number)=>weightGB(model.params,bits)<=usableGB(memory)+1e-9;
export const biggestFit=(memory:number)=>[...openModels].reverse().find(m=>fits(m,4,memory))!;
export const openStars=(jobs:number,tests:number):0|1|2|3=>jobs>=3&&tests<=2?3:jobs>=2?2:jobs>=1?1:0;
