// A real, very small Switch layer: letter tables, a router, a few experts and an output table, trained here with Adam.
// The token is one letter seen with the two before it; the job is the next letter (0 = the word ends).
// As in Fedus, Zoph & Shazeer (2021): the router picks its top expert, the expert's output is scaled by the router's
// probability and added to the token (the residual path), a full expert drops the overflow, and the balancing term is
// strength × N × Σ fᵢ·Pᵢ (their equation 4).
export const SLOT=8,D=3*SLOT,V=27;
export type Batch={x:Uint8Array;y:Uint8Array;n:number};
export type Net={K:number;H:number;w:Float32Array;at:{router:number;experts:number;bias:number;out:number};expertSize:number};
export type Opt={m:Float32Array;v:Float32Array;t:number};
export const makeRandom=(seed:number)=>{let s=seed>>>0;return ()=>{s=(s+0x6d2b79f5)>>>0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/2**32;};};
// Every letter of every word becomes one example. Every tenth word is kept back for marking.
export function makeData(words:readonly string[]):{train:Batch;test:Batch}{
 const pick=(list:readonly string[]):Batch=>{
  const x:number[]=[],y:number[]=[];
  for(const word of list){const c=[...word].map(l=>l.charCodeAt(0)-96);c.forEach((letter,i)=>{x.push(c[i-2]??0,c[i-1]??0,letter);y.push(c[i+1]??0);});}
  return {x:Uint8Array.from(x),y:Uint8Array.from(y),n:y.length};
 };
 const clean=words.filter(w=>/^[a-z]{2,}$/.test(w));
 return {train:pick(clean.filter((_,i)=>i%10!==9)),test:pick(clean.filter((_,i)=>i%10===9))};
}
export function makeNet(K:number,H:number,seed:number):Net{
 const random=makeRandom(seed),gauss=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random());
 const router=3*V*SLOT,expertSize=D*H+H+H*D,experts=router+K*(D+1),out=experts+K*expertSize,bias=out+D*V;
 const w=new Float32Array(bias+V);
 for(let i=0;i<router;i++)w[i]=gauss()*.1;
 for(let i=router;i<experts;i++)w[i]=gauss()*.02;
 for(let e=0;e<K;e++){const at=experts+e*expertSize;for(let i=0;i<D*H;i++)w[at+i]=gauss()/Math.sqrt(D);for(let i=0;i<H*D;i++)w[at+D*H+H+i]=gauss()*.3/Math.sqrt(H);}
 for(let i=out;i<bias;i++)w[i]=gauss()*.1;
 return {K,H,w,at:{router,experts,out,bias},expertSize};
}
export const makeOpt=(net:Net):Opt=>({m:new Float32Array(net.w.length),v:new Float32Array(net.w.length),t:0});
export const totalNumbers=(net:Net)=>net.w.length;
export const usedNumbers=(net:Net)=>net.w.length-(net.K-1)*net.expertSize;
export type Pass={loss:number;right:number;dropped:number;counts:number[];aux:number;took:Int8Array;kept:Uint8Array};
// One pass over `rows` of the data. With `grad`, it also adds up the gradient of loss + balance term.
export function run(net:Net,data:Batch,rows:ArrayLike<number>,{capacity=Infinity,balance=0,grad}:{capacity?:number;balance?:number;grad?:Float32Array}={}):Pass{
 const {K,H,w,at,expertSize}=net,T=rows.length,room=Math.ceil(T/K*capacity);
 const token=new Float32Array(T*D),odds=new Float32Array(T*K),took=new Int8Array(T),kept=new Uint8Array(T),counts=Array<number>(K).fill(0),P=new Float64Array(K);
 for(let t=0;t<T;t++){
  const r=rows[t]!;for(let s=0;s<3;s++){const from=(s*V+data.x[r*3+s]!)*SLOT;for(let i=0;i<SLOT;i++)token[t*D+s*SLOT+i]=w[from+i]!;}
  let top=-Infinity,sum=0;
  for(let e=0;e<K;e++){let z=w[at.router+K*D+e]!;for(let i=0;i<D;i++)z+=w[at.router+e*D+i]!*token[t*D+i]!;odds[t*K+e]=z;if(z>top){top=z;took[t]=e;}}
  for(let e=0;e<K;e++){const p=Math.exp(odds[t*K+e]!-top);odds[t*K+e]=p;sum+=p;}
  for(let e=0;e<K;e++){const p=odds[t*K+e]!/sum;odds[t*K+e]=p;P[e]!+=p/T;}
  // The router has already chosen. A full expert turns the token away; nobody re-routes it.
  if(counts[took[t]!]!++<room)kept[t]=1;
 }
 let loss=0,right=0,dropped=0;
 const h=new Float32Array(H),y=new Float32Array(D),f=new Float32Array(D),q=new Float32Array(V),dy=new Float32Array(D),dx=new Float32Array(D),dz=new Float32Array(K);
 for(let t=0;t<T;t++){
  const e=took[t]!,on=kept[t]!,p=odds[t*K+e]!,A=at.experts+e*expertSize,B=A+D*H,C=B+H,x=t*D,target=data.y[rows[t]!]!;
  if(on){
   for(let j=0;j<H;j++){let s=w[B+j]!;const row=A+j*D;for(let i=0;i<D;i++)s+=w[row+i]!*token[x+i]!;h[j]=s>0?s:0;}
   f.fill(0);for(let j=0;j<H;j++){const hj=h[j]!;if(hj){const row=C+j*D;for(let i=0;i<D;i++)f[i]!+=w[row+i]!*hj;}}
   for(let i=0;i<D;i++)y[i]=token[x+i]!+p*f[i]!;
  }else{dropped++;for(let i=0;i<D;i++)y[i]=token[x+i]!;}
  let top=-Infinity,best=0,sum=0;
  for(let v=0;v<V;v++){let z=w[at.bias+v]!;const row=at.out+v*D;for(let i=0;i<D;i++)z+=w[row+i]!*y[i]!;q[v]=z;if(z>top){top=z;best=v;}}
  for(let v=0;v<V;v++){q[v]=Math.exp(q[v]!-top);sum+=q[v]!;}
  loss-=Math.log(q[target]!/sum);if(best===target)right++;
  if(!grad)continue;
  dy.fill(0);
  for(let v=0;v<V;v++){const g=(q[v]!/sum-(v===target?1:0))/T,row=at.out+v*D;grad[at.bias+v]!+=g;for(let i=0;i<D;i++){grad[row+i]!+=g*y[i]!;dy[i]!+=g*w[row+i]!;}}
  dx.set(dy);
  // Balance term: K·Σ fᵢPᵢ, with the counts fᵢ treated as fixed, exactly as the paper differentiates it.
  let pull=0,mean=0;
  if(on){
   for(let i=0;i<D;i++)pull+=dy[i]!*f[i]!;
   for(let j=0;j<H;j++){const row=C+j*D;let g=0;for(let i=0;i<D;i++){g+=dy[i]!*w[row+i]!;if(h[j])grad[row+i]!+=p*dy[i]!*h[j]!;}
    if(!h[j])continue;g*=p;grad[B+j]!+=g;const a=A+j*D;for(let i=0;i<D;i++){grad[a+i]!+=g*token[x+i]!;dx[i]!+=g*w[a+i]!;}}
  }
  for(let k=0;k<K;k++)mean+=odds[t*K+k]!*(dz[k]=(k===e?pull:0)+balance*K*counts[k]!/T/T);
  for(let k=0;k<K;k++){const g=odds[t*K+k]!*(dz[k]!-mean),row=at.router+k*D;grad[at.router+K*D+k]!+=g;for(let i=0;i<D;i++){grad[row+i]!+=g*token[x+i]!;dx[i]!+=g*w[row+i]!;}}
  const r=rows[t]!;for(let s=0;s<3;s++){const from=(s*V+data.x[r*3+s]!)*SLOT;for(let i=0;i<SLOT;i++)grad[from+i]!+=dx[s*SLOT+i]!;}
 }
 let aux=0;for(let e=0;e<K;e++)aux+=K*counts[e]!/T*P[e]!;
 return {loss:loss/T,right:right/T,dropped:dropped/T,counts,aux,took,kept};
}
// Adam for the tables and experts; plain gradient steps for the router, so the biggest expert gets the biggest push.
export function learn(net:Net,opt:Opt,grad:Float32Array,rate:number,routerRate:number){
 opt.t++;const {m,v}=opt,{w,at}=net,a=1-.9**opt.t,b=1-.999**opt.t;
 for(let i=0;i<w.length;i++){
  const g=grad[i]!;if(i>=at.router&&i<at.experts){w[i]!-=routerRate*g;continue;}
  m[i]=.9*m[i]!+.1*g;v[i]=.999*v[i]!+.001*g*g;w[i]!-=rate*(m[i]!/a)/(Math.sqrt(v[i]!/b)+1e-8);
 }
}
