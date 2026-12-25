import {learn,makeData,makeNet,makeOpt,makeRandom,run,type Batch,type Net,type Pass} from './moe-train';
import {starsFor} from './played';
export const EXPERTS=8,HIDDEN=16,STEPS=1000,BATCH=96,ROOM=1.25,TRIES=3,RATE=.006,ROUTER_RATE=5;
export const names='ABCDEFGH';
// How hard the balancing term pushes. The Switch paper settled on 0.01 for its own models.
// The middle stop is too strong and the first is too weak, so a win takes reading the result of a run.
export const strengths=[.003,.01,.03,.1,.3,1,3,10,30,100,300];
// From 0.03 to 0.3 eight experts beat one for every starting point the page can use.
export const sideOf=(strength:number):'weak'|'good'|'strong'=>strength<.03?'weak':strength>.3?'strong':'good';
export type Training={net:Net;step:(count:number)=>number;done:()=>boolean};
// Practice puts no limit on an expert; the limit applies when the model is marked.
export function startTraining(data:Batch,seed:number,balance:number,experts=EXPERTS):Training{
 const net=makeNet(experts,HIDDEN,seed),opt=makeOpt(net),random=makeRandom(seed+99),grad=new Float32Array(net.w.length),rows=new Int32Array(BATCH);
 let at=0;
 return {net,done:()=>at>=STEPS,step(count){
  for(let i=0;i<count&&at<STEPS;i++,at++){
   grad.fill(0);for(let b=0;b<BATCH;b++)rows[b]=Math.floor(random()*data.n);
   run(net,data,rows,{balance,grad});const k=1-at/STEPS*.8;learn(net,opt,grad,RATE*k,ROUTER_RATE*k);
  }
  return at;
 }};
}
export const upTo=(n:number)=>Int32Array.from({length:n},(_,i)=>i);
export const mark=(net:Net,data:Batch,limited=true,count=data.n):Pass=>run(net,data,upTo(count),{capacity:limited?ROOM:Infinity});
export const biggest=(pass:Pass)=>Math.max(...pass.counts)/pass.took.length;
export type Split='even'|'few'|'one';
export const splitOf=(share:number):Split=>share>=.75?'one':share>=.3?'few':'even';
// Better means more letters right than the lone expert, whole points compared: a tie is not a win.
export const beats=(right:number,lone:number)=>Math.round(right*1000)>Math.round(lone*1000);
export const DROP_LIMIT=.03;
export const wins=(pass:Pass,lone:number)=>beats(pass.right,lone)&&pass.dropped<=DROP_LIMIT;
export const moeStars=(won:boolean,tries:number,called:boolean)=>won?tries<=2?3:2:starsFor(called?1:0,[1,2,3]);
// Names a person might give an expert. Each is a rule about the letter or its place, so it can be marked.
const vowel=(n:number)=>[1,5,9,15,21].includes(n);
export const labels:{id:string;name:string;fits:(before:number,letter:number)=>boolean}[]=[
 {id:'vowels',name:'Vowels',fits:(_,l)=>vowel(l)},
 {id:'consonants',name:'Consonants',fits:(_,l)=>!vowel(l)},
 {id:'first',name:'First letters of words',fits:b=>b===0},
 {id:'after-vowel',name:'Letters after a vowel',fits:b=>vowel(b)},
 {id:'after-consonant',name:'Letters after a consonant',fits:b=>b!==0&&!vowel(b)}
];
export type Fit={id:string;name:string;right:number;found:number;fit:number};
// right: of the letters this expert took, the share the name describes. found: of all letters the name describes, the share it took.
export function nameFits(data:Batch,pass:Pass,expert:number):Fit[]{
 return labels.map(({id,name,fits})=>{let took=0,named=0,both=0;
  for(let i=0;i<pass.took.length;i++){const mine=pass.took[i]===expert,match=fits(data.x[i*3+1]!,data.x[i*3+2]!);if(mine)took++;if(match)named++;if(mine&&match)both++;}
  const right=took?both/took:0,found=named?both/named:0;return {id,name,right,found,fit:both?2*right*found/(right+found):0};
 });
}
export {makeData};
