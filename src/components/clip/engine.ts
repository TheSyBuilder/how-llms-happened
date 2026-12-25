// A small CLIP that trains in the browser. Two encoders, one for pictures and one for captions, share one
// space and learn only from the paper's symmetric contrastive loss (Radford et al. 2021, Figure 3).
// Everything is a pure function of the seed.
export const N=16,PIXELS=N*N;
export const shapes=['circle','square','triangle','cross'] as const;
export const fills=['solid','outlined','striped','dotted'] as const;
export const sizes=['small','big'] as const;
export type Combo={shape:number;fill:number;size:number};
export type Rand=()=>number;
export function makeRand(seed:number):Rand{
 let s=seed>>>0;
 return ()=>{s=(s+0x6d2b79f5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
}
export function shuffle<T>(list:readonly T[],rand:Rand):T[]{
 const out=[...list];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[out[i],out[j]]=[out[j]!,out[i]!];}
 return out;
}

// ---- Pictures: black-and-white, N by N, drawn on the spot ------------------------------------
function inside(shape:number,x:number,y:number,s:number){
 if(x<0||y<0||x>=s||y>=s)return false;
 const c=(s-1)/2;
 if(shape===0)return Math.hypot(x-c,y-c)<=s/2+.1;
 if(shape===1)return true;
 if(shape===2)return Math.abs(x-c)<=(y+.6)/2;
 const third=Math.round(s/3),arm=third+(third%2===s%2?0:1),a=(s-arm)/2;
 return (x>=a&&x<a+arm)||(y>=a&&y<a+arm);
}
/** One picture of a combination. The generator picks the exact width and where the shape sits. */
export function drawPicture({shape,fill,size}:Combo,rand:Rand):Float32Array{
 const s=(size?12:6)+Math.floor(rand()*2),room=N-s,slack=Math.min(room,4);
 const place=()=>Math.floor((room-slack)/2+rand()*(slack+1)),left=place(),top=place(),out=new Float32Array(PIXELS);
 for(let y=0;y<s;y++)for(let x=0;x<s;x++){
  if(!inside(shape,x,y,s))continue;
  const edge=!inside(shape,x-1,y,s)||!inside(shape,x+1,y,s)||!inside(shape,x,y-1,s)||!inside(shape,x,y+1,s);
  if(fill===0||(fill===1?edge:fill===2?y%2===0:(x+y)%2===0))out[(top+y)*N+left+x]=1;
 }
 return out;
}

// ---- Captions --------------------------------------------------------------------------------
const words:readonly string[]=['a',...sizes,...fills,...shapes];
export const captionOf=(c:Combo)=>`a ${sizes[c.size]} ${fills[c.fill]} ${shapes[c.shape]}`;
export type Label={shape:number;fill:number;text:string};
/** The label set for naming a picture: 16 captions, written after training, none of them with a size word. */
export const labels:readonly Label[]=shapes.flatMap((s,shape)=>fills.map((f,fill)=>({shape,fill,text:`a ${f} ${s}`})));

// ---- What is held back ------------------------------------------------------------------------
export type Held={shape:number;fill:number}[];
/** One pattern held back per shape, all four different, so each word is still seen many times. */
export const pickHeld=(rand:Rand):Held=>shuffle([0,1,2,3],rand).map((fill,shape)=>({shape,fill}));
export const isHeld=(held:Held,c:{shape:number;fill:number})=>held.some(h=>h.shape===c.shape&&h.fill===c.fill);
export const trainingCombos=(held:Held):Combo[]=>labels.filter(l=>!isHeld(held,l)).flatMap(({shape,fill})=>[0,1].map(size=>({shape,fill,size})));

// ---- The two encoders --------------------------------------------------------------------------
const PATCH=5,FILTERS=16,SIDE=N-PATCH+1,POOL=4,CELLS=(SIDE/POOL)**2,FEATURES=FILTERS*CELLS,HIDDEN=48;
export const DIM=16,BATCH=12,STEPS=900;
const RATE=.003,MAX_SCALE=Math.log(100);
type Param={w:Float32Array;g:Float32Array;m:Float32Array;v:Float32Array};
const param=(n:number,make:()=>number):Param=>({w:Float32Array.from({length:n},make),g:new Float32Array(n),m:new Float32Array(n),v:new Float32Array(n)});
type Model={conv:Param;convB:Param;hid:Param;hidB:Param;img:Param;imgB:Param;txt:Param;scale:Param};
export type Trainer={model:Model;rand:Rand;combos:Combo[];step:number};
export function newTrainer(seed:number,held:Held):Trainer{
 const rand=makeRand(seed),normal=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
 const dense=(i:number,o:number,gain=2)=>{const s=Math.sqrt(gain/i);return param(i*o,()=>s*normal());},zero=(n:number)=>param(n,()=>0);
 return {rand,combos:trainingCombos(held),step:0,model:{
  conv:dense(PATCH*PATCH,FILTERS),convB:zero(FILTERS),hid:dense(FEATURES,HIDDEN),hidB:zero(HIDDEN),img:dense(HIDDEN,DIM,1),imgB:zero(DIM),
  txt:dense(words.length,DIM),scale:param(1,()=>Math.log(1/.07)), // the paper's starting temperature, 0.07
 }};
}
type Seen={x:Float32Array;feat:Float32Array;from:Int32Array;hidden:Float32Array;norm:number;out:Float32Array};
function unit(raw:Float32Array){let n=0;for(let i=0;i<DIM;i++)n+=raw[i]!*raw[i]!;n=Math.sqrt(n)+1e-8;for(let i=0;i<DIM;i++)raw[i]!/=n;return n;}
function look(m:Model,x:Float32Array):Seen{
 // 16 learned 5x5 filters slide over the picture; each keeps its strongest match in each of 9 regions. Ink is 1 and paper 0.
 const feat=new Float32Array(FEATURES),from=new Int32Array(FEATURES).fill(-1),y=new Float32Array(FILTERS),side=SIDE/POOL,filters=m.conv.w,hw=m.hid.w,iw=m.img.w;
 for(let i=0;i<SIDE;i++)for(let j=0;j<SIDE;j++){
  y.set(m.convB.w);let any=false;
  for(let a=0;a<PATCH;a++)for(let b=0;b<PATCH;b++){if(!x[(i+a)*N+j+b])continue;any=true;for(let k=0,p=(a*PATCH+b)*FILTERS;k<FILTERS;k++)y[k]!+=filters[p+k]!;}
  if(!any)continue;
  const c=(Math.floor(i/POOL)*side+Math.floor(j/POOL))*FILTERS;
  for(let k=0;k<FILTERS;k++)if(y[k]!>feat[c+k]!){feat[c+k]=y[k]!;from[c+k]=i*N+j;}
 }
 const hidden=Float32Array.from(m.hidB.w),out=Float32Array.from(m.imgB.w);
 for(let f=0;f<FEATURES;f++){const v=feat[f]!;if(v)for(let h=0,p=f*HIDDEN;h<HIDDEN;h++)hidden[h]!+=v*hw[p+h]!;}
 for(let h=0;h<HIDDEN;h++){const v=hidden[h]!;if(v<=0){hidden[h]=0;continue;}for(let d=0,p=h*DIM;d<DIM;d++)out[d]!+=v*iw[p+d]!;}
 return {x,feat,from,hidden,norm:unit(out),out};
}
type Read={tokens:number[];norm:number;out:Float32Array};
function read(m:Model,caption:string):Read{
 // Bag of words: one learned vector per word, added up.
 const tokens=caption.split(' ').map(w=>words.indexOf(w)).filter(i=>i>=0),out=new Float32Array(DIM);
 for(const t of tokens)for(let d=0;d<DIM;d++)out[d]!+=m.txt.w[t*DIM+d]!;
 return {tokens,norm:unit(out),out};
}
export const embedPicture=(t:Trainer,x:Float32Array)=>look(t.model,x).out;
export const embedCaption=(t:Trainer,caption:string)=>read(t.model,caption).out;
export function dot(a:Float32Array,b:Float32Array){let s=0;for(let i=0;i<a.length;i++)s+=a[i]!*b[i]!;return s;}

/** Softmax cross-entropy read across the rows and down the columns, averaged; also its gradient for every cell. */
export function contrastive(scores:number[][]):{loss:number;grad:number[][]}{
 const n=scores.length,grad=scores.map(row=>row.map(()=>0));let loss=0;
 const line=(get:(k:number)=>number,own:number,add:(k:number,g:number)=>void)=>{
  let top=-Infinity,sum=0;for(let k=0;k<n;k++)top=Math.max(top,get(k));
  for(let k=0;k<n;k++)sum+=Math.exp(get(k)-top);
  for(let k=0;k<n;k++){const p=Math.exp(get(k)-top)/sum;add(k,(p-(k===own?1:0))/(2*n));if(k===own)loss-=Math.log(p)/(2*n);}
 };
 for(let i=0;i<n;i++){
  line(k=>scores[i]![k]!,i,(k,g)=>{grad[i]![k]!+=g;});
  line(k=>scores[k]![i]!,i,(k,g)=>{grad[k]![i]!+=g;});
 }
 return {loss,grad};
}
/** One training step on a fresh batch of matching pairs. Returns the loss. */
export function trainStep(t:Trainer):number{
 const {model:m,rand}=t,batch=shuffle(t.combos,rand).slice(0,BATCH);
 const pics=batch.map(c=>look(m,drawPicture(c,rand))),caps=batch.map(c=>read(m,captionOf(c))),scale=Math.exp(m.scale.w[0]!);
 const {loss,grad}=contrastive(pics.map(p=>caps.map(c=>scale*dot(p.out,c.out))));
 const back=(mine:{out:Float32Array;norm:number},others:{out:Float32Array}[],g:(k:number)=>number)=>{
  const up=new Float32Array(DIM);others.forEach((o,k)=>{const w=g(k)*scale;for(let d=0;d<DIM;d++)up[d]!+=w*o.out[d]!;});
  const along=dot(up,mine.out);for(let d=0;d<DIM;d++)up[d]=(up[d]!-along*mine.out[d]!)/mine.norm;
  return up;
 };
 pics.forEach((p,i)=>{
  caps.forEach((c,j)=>{m.scale.g[0]!+=grad[i]![j]!*scale*dot(p.out,c.out);});
  const up=back(p,caps,k=>grad[i]![k]!),hg=new Float32Array(HIDDEN),hw=m.hid.w,hd=m.hid.g,cd=m.conv.g;
  for(let d=0;d<DIM;d++)m.imgB.g[d]!+=up[d]!;
  for(let h=0;h<HIDDEN;h++){const v=p.hidden[h]!;if(!v)continue;let s=0;for(let d=0,q=h*DIM;d<DIM;d++){s+=m.img.w[q+d]!*up[d]!;m.img.g[q+d]!+=v*up[d]!;}hg[h]=s;m.hidB.g[h]!+=s;}
  for(let f=0;f<FEATURES;f++){
   const v=p.feat[f]!;if(!v)continue;let s=0;
   for(let h=0,q=f*HIDDEN;h<HIDDEN;h++){const g=hg[h]!;s+=hw[q+h]!*g;hd[q+h]!+=v*g;}
   const at=p.from[f]!,i0=Math.floor(at/N),j0=at%N,k=f%FILTERS;m.convB.g[k]!+=s;
   for(let a=0;a<PATCH;a++)for(let b=0;b<PATCH;b++)if(p.x[(i0+a)*N+j0+b])cd[(a*PATCH+b)*FILTERS+k]!+=s;
  }
 });
 caps.forEach((c,j)=>{const up=back(c,pics,k=>grad[k]![j]!);for(const w of c.tokens)for(let d=0;d<DIM;d++)m.txt.g[w*DIM+d]!+=up[d]!;});
 // Adam, the paper's optimizer, with a rate that falls to a tenth.
 const rate=RATE*(1-.9*Math.min(1,t.step/STEPS)),k=++t.step,c1=1-.9**k,c2=1-.999**k;
 for(const {w,g:grads,m:mean,v:square} of Object.values(m))for(let i=0;i<w.length;i++){
  const g=grads[i]!;grads[i]=0;mean[i]=.9*mean[i]!+.1*g;square[i]=.999*square[i]!+.001*g*g;
  w[i]!-=rate*(mean[i]!/c1)/(Math.sqrt(square[i]!/c2)+1e-8);
 }
 m.scale.w[0]=Math.min(m.scale.w[0]!,MAX_SCALE);
 return loss;
}

// ---- Naming pictures with nothing but captions --------------------------------------------------
/** All 16 captions ranked for one picture, with the share a softmax gives each. */
export function rank(t:Trainer,x:Float32Array):(Label&{share:number})[]{
 const u=embedPicture(t,x),scale=Math.exp(t.model.scale.w[0]!),s=labels.map(l=>scale*dot(u,embedCaption(t,l.text)));
 const top=Math.max(...s),sum=s.reduce((a,v)=>a+Math.exp(v-top),0);
 return labels.map((l,i)=>({...l,share:Math.exp(s[i]!-top)/sum})).sort((a,b)=>b.share-a.share);
}
/** Fraction of pictures whose property the model reads right from bare words such as "a striped", "a small" or "a circle". */
export type Property='fill'|'size'|'shape';
const probeWords:Record<Property,readonly string[]>={fill:fills,size:sizes,shape:shapes};
export function readProperties(t:Trainer,probe:{combo:Combo;x:Float32Array}[]):Record<Property,number>{
 const right={fill:0,size:0,shape:0},keys=Object.keys(right) as Property[];
 const caps=keys.map(k=>probeWords[k].map(w=>embedCaption(t,`a ${w}`)));
 for(const {combo,x} of probe){
  const u=embedPicture(t,x);
  keys.forEach((k,i)=>{const s=caps[i]!.map(c=>dot(u,c));if(s.indexOf(Math.max(...s))===combo[k])right[k]++;});
 }
 for(const k of keys)right[k]/=probe.length;
 return right;
}
/** Two fresh pictures of every combination in training. */
export const makeProbe=(held:Held,rand:Rand)=>[...trainingCombos(held),...trainingCombos(held)].map(combo=>({combo,x:drawPicture(combo,rand)}));

export const TRIALS=40;
export type Exam=Label&{right:number;held:boolean;mostly:string};
/** 40 new pictures of each of the 16 combinations, half small and half big. `mostly` is its commonest answer. */
export function examine(t:Trainer,held:Held,rand:Rand):Exam[]{
 return labels.map(l=>{
  const said:Record<string,number>={};
  for(let k=0;k<TRIALS;k++){const top=rank(t,drawPicture({...l,size:k%2},rand))[0]!.text;said[top]=(said[top]??0)+1;}
  return {...l,right:said[l.text]??0,held:isHeld(held,l),mostly:Object.entries(said).sort((a,b)=>b[1]-a[1])[0]![0]};
 });
}

// ---- The flat map ---------------------------------------------------------------------------------
/** The two directions in which these points differ most, nudged from the last pair so the map moves smoothly. */
export function flatten(points:Float32Array[],last?:Float32Array[]):{axes:Float32Array[];xy:[number,number][]}{
 const mean=new Float32Array(DIM);for(const p of points)for(let d=0;d<DIM;d++)mean[d]!+=p[d]!/points.length;
 const rows=points.map(p=>p.map((v,d)=>v-mean[d]!));
 let axes=last??[0,1].map(k=>Float32Array.from({length:DIM},(_,d)=>Math.cos((k+1)*(d+1))));
 for(let turn=0;turn<(last?3:40);turn++){
  axes=axes.map(a=>{const next=new Float32Array(DIM);for(const r of rows){const s=dot(r,a);for(let d=0;d<DIM;d++)next[d]!+=s*r[d]!;}return next;});
  unit(axes[0]!);const s=dot(axes[0]!,axes[1]!);for(let d=0;d<DIM;d++)axes[1]![d]!-=s*axes[0]![d]!;unit(axes[1]!);
 }
 return {axes,xy:rows.map(r=>[dot(r,axes[0]!),dot(r,axes[1]!)])};
}
