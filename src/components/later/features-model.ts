// The toy model of superposition from Elhage et al. (2022), small enough to train on a phone: five ideas are
// squeezed into two numbers, h = Wx, and read back out as x' = ReLU(Wᵀh + b). Then a sparse autoencoder in the
// form Templeton et al. (2024) used is trained on h. Training uses only + − × ÷ and Math.sqrt on a seeded
// generator, so one seed gives the same weights in every browser.
export const IDEAS=[
 {letter:'B',name:'Bridges',weight:1},
 {letter:'R',name:'Rain',weight:.8},
 {letter:'C',name:'Chess',weight:.64},
 {letter:'J',name:'Jazz',weight:.51},
 {letter:'S',name:'Soup',weight:.41},
] as const;
export const N=IDEAS.length,COMMON=4/5,RARE=1/12,STEPS=3000,SEEDS=6;
const BATCH=256,PARAMS=3*N;

export function random(seed:number){
 let s=seed>>>0;
 return ()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/2**32;};
}
// Adam with the learning rate held for 60% of the run, then eased down to 5%.
type Adam={m:Float64Array;v:Float64Array;b1:number;b2:number;step:number};
const newAdam=(size:number):Adam=>({m:new Float64Array(size),v:new Float64Array(size),b1:1,b2:1,step:0});
function descend(values:Float64Array,grad:Float64Array,state:Adam,peak:number){
 const late=Math.max(0,state.step/STEPS-.6)/.4,rate=peak*(1-.95*Math.min(1,late));
 state.b1*=.9;state.b2*=.999;state.step++;
 for(let j=0;j<values.length;j++){
  const g=grad[j]!/BATCH;
  state.m[j]=.9*state.m[j]!+.1*g;state.v[j]=.999*state.v[j]!+.001*g*g;
  values[j]!-=rate*(state.m[j]!/(1-state.b1))/(Math.sqrt(state.v[j]!/(1-state.b2))+1e-8);
 }
}

// Weights are stored as five (x, y) arrows, then the five biases.
export type Packer={values:Float64Array;adam:Adam;next:()=>number;density:number};
export function newPacker(seed:number,density:number):Packer{
 const next=random(seed),values=new Float64Array(PARAMS);
 for(let i=0;i<2*N;i++)values[i]=next()-.5;
 return {values,adam:newAdam(PARAMS),next,density};
}
// One idea is on with probability `density`, at a strength drawn evenly from 0 to 1.
function draw(x:Float64Array,next:()=>number,density:number){for(let i=0;i<N;i++){const on=next()<density,strength=next();x[i]=on?strength:0;}}
export function trainPacker(packer:Packer,steps:number){
 const {values:w,next,density}=packer,x=new Float64Array(N),grad=new Float64Array(PARAMS);
 for(let t=0;t<steps&&packer.adam.step<STEPS;t++){
  grad.fill(0);
  for(let k=0;k<BATCH;k++){
   draw(x,next,density);
   let hx=0,hy=0,gx=0,gy=0;
   for(let i=0;i<N;i++){hx+=w[2*i]!*x[i]!;hy+=w[2*i+1]!*x[i]!;}
   for(let i=0;i<N;i++){
    const out=w[2*i]!*hx+w[2*i+1]!*hy+w[2*N+i]!;
    if(out<=0)continue;
    const e=2*IDEAS[i]!.weight*(out-x[i]!);
    grad[2*N+i]!+=e;grad[2*i]!+=e*hx;grad[2*i+1]!+=e*hy;
    gx+=e*w[2*i]!;gy+=e*w[2*i+1]!;
   }
   for(let i=0;i<N;i++){grad[2*i]!+=gx*x[i]!;grad[2*i+1]!+=gy*x[i]!;}
  }
  descend(w,grad,packer.adam,.03);
 }
}

// A fixed set of examples for scoring. Rows with nothing on are only counted.
export type Examples={rows:Float64Array[];empty:number;nothing:number[]};
export function makeExamples(density:number,count=12000):Examples{
 const next=random(2022),rows:Float64Array[]=[];let empty=0;
 for(let k=0;k<count;k++){const x=new Float64Array(N);draw(x,next,density);if(x.some(v=>v>0))rows.push(x);else empty++;}
 const nothing=IDEAS.map((_,i)=>{let sum=0,square=0;for(const x of rows){sum+=x[i]!;square+=x[i]!*x[i]!;}return square/count-(sum/count)**2;});
 return {rows,empty,nothing};
}
export type Reading={loss:number;bias:number[];readable:number[]};
// The paper's weighted squared error for a set of arrows, with each idea's bias set to its best value.
export function read(arrows:ArrayLike<number>,examples:Examples):Reading{
 const {rows,empty,nothing}=examples,count=rows.length+empty,projected=new Float64Array(rows.length);
 const bias:number[]=[],readable:number[]=[];let loss=0;
 for(let i=0;i<N;i++){
  const ax=arrows[2*i]!,ay=arrows[2*i+1]!;
  rows.forEach((x,k)=>{let hx=0,hy=0;for(let j=0;j<N;j++){hx+=arrows[2*j]!*x[j]!;hy+=arrows[2*j+1]!*x[j]!;}projected[k]=ax*hx+ay*hy;});
  const error=(b:number)=>{let sum=empty*(b>0?b*b:0);for(let k=0;k<rows.length;k++){const out=projected[k]!+b,d=(out>0?out:0)-rows[k]![i]!;sum+=d*d;}return sum/count;};
  let best=0,low=error(0);
  for(let width=.2;width>.002;width/=2.5){const middle=best;for(let s=-3;s<=3;s++){const e=error(middle+s*width);if(e<low){low=e;best=middle+s*width;}}}
  bias.push(best);readable.push(Math.max(0,1-low/nothing[i]!));loss+=IDEAS[i]!.weight*low;
 }
 return {loss,bias,readable};
}
export const lossOfNothing=(examples:Examples)=>examples.nothing.reduce((sum,v,i)=>sum+v*IDEAS[i]!.weight,0);

export type Shape='two'|'pairs'|'five'|'other';
export const length=(arrows:ArrayLike<number>,i:number)=>Math.hypot(arrows[2*i]!,arrows[2*i+1]!);
export const degrees=(x:number,y:number)=>(Math.round(Math.atan2(y,x)*180/Math.PI)+360)%360;
export const between=(a:number,b:number)=>Math.abs((a-b+540)%360-180);
export const keptIdeas=(arrows:ArrayLike<number>)=>IDEAS.map((_,i)=>i).filter(i=>length(arrows,i)>.3);
export function shapeOf(arrows:ArrayLike<number>):Shape{
 const kept=keptIdeas(arrows);
 return kept.length===2?'two':kept.length===4?'pairs':kept.length===5?'five':'other';
}

// How strongly something fires for each idea on its own, averaged over strengths from 0 to 1.
export type Shares={share:number[];total:number;top:number};
function shares(fire:(x:number,y:number)=>number,arrows:ArrayLike<number>):Shares{
 const mean=IDEAS.map((_,i)=>{let sum=0;for(let q=1;q<=20;q++)sum+=fire(arrows[2*i]!*q/20,arrows[2*i+1]!*q/20);return sum/20;});
 const total=mean.reduce((a,b)=>a+b,0),share=mean.map(v=>total?v/total:0);
 return {share,total,top:share.indexOf(Math.max(...share))};
}
// A probe is one direction with a cut-off: it fires for points far enough along it.
export const CUTOFF=.4,ISOLATED=.85;
export const probeFires=(angle:number,x:number,y:number)=>Math.max(0,Math.cos(angle*Math.PI/180)*x+Math.sin(angle*Math.PI/180)*y-CUTOFF);
// One stored number on its own: the ideas that push it up (sign 1) or down (sign -1).
export const numberShares=(sign:1|-1,arrows:ArrayLike<number>)=>shares(x=>Math.max(0,sign*x),arrows);
export const probeShares=(angle:number,arrows:ArrayLike<number>)=>shares((x,y)=>probeFires(angle,x,y),arrows);

// The sparse autoencoder: fires = ReLU(E·h + bias), rebuilt = centre + Σ fires × direction. It minimises squared
// error plus λ × fires × |direction|, which pushes it to explain each point with few entries.
export type Dictionary={entries:number;arrows:ArrayLike<number>;directions:Float64Array;encoder:Float64Array;bias:Float64Array;centre:Float64Array;adams:Adam[];next:()=>number;density:number};
export const SPARSITY=.3,CLEAN=.8;
export function newDictionary(seed:number,entries:number,arrows:ArrayLike<number>,density:number):Dictionary{
 const next=random(seed),directions=new Float64Array(2*entries);
 for(let i=0;i<entries;i++){
  let x=0,y=0,size=0;
  do{x=next()*2-1;y=next()*2-1;size=Math.sqrt(x*x+y*y);}while(size>1||size<.1);
  directions[2*i]=x/size/2;directions[2*i+1]=y/size/2;
 }
 const parts=[2*entries,2*entries,entries,2];
 return {entries,arrows,directions,encoder:directions.slice(),bias:new Float64Array(entries),centre:new Float64Array(2),adams:parts.map(newAdam),next,density};
}
export function trainDictionary(dict:Dictionary,steps:number){
 const {entries,arrows:w,directions:d,encoder:e,bias,centre,next,density}=dict;
 const parts=[d,e,bias,centre],grads=parts.map(part=>new Float64Array(part.length)),x=new Float64Array(N),fires=new Float64Array(entries),size=new Float64Array(entries);
 const [gd,ge,gb,gc]=grads as [Float64Array,Float64Array,Float64Array,Float64Array];
 for(let t=0;t<steps&&dict.adams[0]!.step<STEPS;t++){
  for(const grad of grads)grad.fill(0);
  for(let i=0;i<entries;i++)size[i]=Math.sqrt(d[2*i]!*d[2*i]!+d[2*i+1]!*d[2*i+1]!)+1e-9;
  for(let k=0;k<BATCH;k++){
   draw(x,next,density);
   let hx=0,hy=0;for(let i=0;i<N;i++){hx+=w[2*i]!*x[i]!;hy+=w[2*i+1]!*x[i]!;}
   let ex=centre[0]!-hx,ey=centre[1]!-hy;
   for(let i=0;i<entries;i++){const f=e[2*i]!*hx+e[2*i+1]!*hy+bias[i]!;fires[i]=f>0?f:0;ex+=fires[i]!*d[2*i]!;ey+=fires[i]!*d[2*i+1]!;}
   ex*=2;ey*=2;gc[0]!+=ex;gc[1]!+=ey;
   for(let i=0;i<entries;i++){
    const f=fires[i]!;if(f<=0)continue;
    gd[2*i]!+=f*(ex+SPARSITY*d[2*i]!/size[i]!);gd[2*i+1]!+=f*(ey+SPARSITY*d[2*i+1]!/size[i]!);
    const g=ex*d[2*i]!+ey*d[2*i+1]!+SPARSITY*size[i]!;
    ge[2*i]!+=g*hx;ge[2*i+1]!+=g*hy;gb[i]!+=g;
   }
  }
  parts.forEach((part,q)=>descend(part,grads[q]!,dict.adams[q]!,.01));
 }
}
export const entryFires=(dict:Dictionary,i:number,x:number,y:number)=>Math.max(0,dict.encoder[2*i]!*x+dict.encoder[2*i+1]!*y+dict.bias[i]!)*length(dict.directions,i);
export type Entry=Shares&{verdict:'found'|'copy'|'blend'|'dead'};
export function judge(dict:Dictionary):Entry[]{
 const list=Array.from({length:dict.entries},(_,i)=>shares((x,y)=>entryFires(dict,i,x,y),dict.arrows));
 const alive=(entry:Shares)=>entry.total>.01,clean=(entry:Shares)=>alive(entry)&&entry.share[entry.top]!>=CLEAN;
 // The strongest clean entry for an idea is the find; other clean entries on it are copies, which is how a feature splits here.
 const first=IDEAS.map((_,i)=>list.reduce((best,entry,k)=>clean(entry)&&entry.top===i&&(best<0||entry.total>list[best]!.total)?k:best,-1));
 return list.map((entry,k)=>({...entry,verdict:!alive(entry)?'dead':!clean(entry)?'blend':first[entry.top]===k?'found':'copy'}));
}
export const foundIdeas=(entries:Entry[])=>IDEAS.map((_,i)=>i).filter(i=>entries.some(e=>e.verdict==='found'&&e.top===i));

// Clamping: replace one entry's activation with `times` × its maximum and leave the rest of h alone.
export function strongest(dict:Dictionary,i:number,examples:Examples){
 let most=0;
 for(const x of examples.rows){let hx=0,hy=0;for(let j=0;j<N;j++){hx+=dict.arrows[2*j]!*x[j]!;hy+=dict.arrows[2*j+1]!*x[j]!;}most=Math.max(most,entryFires(dict,i,hx,hy));}
 return most;
}
export function clamp(dict:Dictionary,i:number,h:[number,number],value:number):[number,number]{
 const size=length(dict.directions,i),change=value-entryFires(dict,i,h[0],h[1]);
 return [h[0]+change*dict.directions[2*i]!/size,h[1]+change*dict.directions[2*i+1]!/size];
}
export const readBack=(arrows:ArrayLike<number>,bias:ArrayLike<number>,h:[number,number])=>IDEAS.map((_,i)=>Math.max(0,arrows[2*i]!*h[0]+arrows[2*i+1]!*h[1]+bias[i]!));
// The idea pointing most directly away from the clamped one, so the example starts on the far side.
export function farthest(arrows:ArrayLike<number>,from:number){
 const angle=(i:number)=>degrees(arrows[2*i]!,arrows[2*i+1]!);
 return keptIdeas(arrows).reduce((best,i)=>between(angle(i),angle(from))>between(angle(best),angle(from))?i:best,from);
}

// Scoring, 100 points: the packing (30), five pins (8 each) and five calls (6 each, and a wrong call takes 6 away).
// The packing is marked against the trained one. An idea left out cannot be read back, so it costs its fifth of the marks.
export const PACK=30,PIN=8,CALL=6;
export const packPoints=(mine:number,trained:number,kept:number)=>Math.round(PACK*Math.min(1,Math.max(0,(trained/mine-.4)/.55))*kept/N);
export const callPoints=(right:number)=>CALL*Math.max(0,right-(N-right));
/** What held a packing back: the one change that would lower its error most. */
export type Fault={kind:'missing';ideas:number[]}|{kind:'short'|'long';even:boolean}|{kind:'spacing';pair:[number,number]};
export function packFault(arrows:ArrayLike<number>,trained:ArrayLike<number>,examples:Examples):Fault{
 const kept=keptIdeas(arrows);
 if(kept.length<N)return {kind:'missing',ideas:IDEAS.map((_,i)=>i).filter(i=>!kept.includes(i))};
 const angle=(i:number)=>Math.atan2(arrows[2*i+1]!,arrows[2*i]!),order=[...kept].sort((a,b)=>angle(a)-angle(b));
 const build=(turn:(i:number)=>number,size:(i:number)=>number)=>IDEAS.flatMap((_,i)=>[Math.cos(turn(i))*size(i),Math.sin(turn(i))*size(i)]);
 const spread=read(build(i=>angle(order[0]!)+order.indexOf(i)*2*Math.PI/N,i=>length(arrows,i)),examples).loss,resized=read(build(angle,i=>length(trained,i)),examples).loss;
 const gaps=order.map((i,k)=>({pair:[i,order[(k+1)%N]!] as [number,number],gap:between(degrees(arrows[2*i]!,arrows[2*i+1]!),degrees(arrows[2*order[(k+1)%N]!]!,arrows[2*order[(k+1)%N]!+1]!))}));
 const closest=gaps.reduce((a,b)=>b.gap<a.gap?b:a);
 if(spread<resized)return {kind:'spacing',pair:closest.pair};
 const total=(list:ArrayLike<number>)=>IDEAS.reduce((sum,_,i)=>sum+length(list,i),0);
 return {kind:total(arrows)<total(trained)?'short':'long',even:gaps.every(g=>Math.abs(g.gap-360/N)<=15)};
}
export const pinPoints=(angles:number[],arrows:ArrayLike<number>)=>PIN*new Set(angles.map(a=>probeShares(a,arrows)).filter(s=>s.share[s.top]!>=ISOLATED).map(s=>s.top)).size;
