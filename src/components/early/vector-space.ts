// The map and the word calculator. Both work on unit vectors, so a dot product is a cosine.
import type {VectorData} from './parse-vectors';
export type Vec=Float64Array;
export function unit(data:VectorData,i:number):Vec {
 const out=new Float64Array(data.dim),n=data.norms[i]!;
 for(let k=0;k<data.dim;k++)out[k]=data.vectors[i*data.dim+k]!/n;
 return out;
}
const dot=(a:Vec,b:Vec)=>{let s=0;for(let k=0;k<a.length;k++)s+=a[k]!*b[k]!;return s;};
export function normalise(v:Vec):Vec {const n=Math.sqrt(dot(v,v))||1;return v.map(x=>x/n);}
/** Cosine of every word in the list with `v`. */
export function similarities(data:VectorData,v:Vec):Float32Array {
 const sims=new Float32Array(data.words.length),u=normalise(v),{dim,vectors,norms}=data;
 for(let i=0;i<sims.length;i++){let s=0;for(let k=0;k<dim;k++)s+=vectors[i*dim+k]!*u[k]!;sims[i]=s/norms[i]!;}
 return sims;
}

export type Space={sims:Float32Array;angle:(i:number)=>number;field:number[]};
const NEAR=250;
/**
 A flat map around one point. The distance from the middle keeps the true closeness. The direction is where the 50
 numbers get flattened: it uses the two directions in which the point's 250 nearest words differ most (their first two
 principal components), so words of one topic tend to land on one side.
*/
export function spaceAround(data:VectorData,centre:Vec):Space {
 const {dim}=data,u=normalise(centre),sims=similarities(data,u);
 const order=Array.from(sims.keys()).sort((a,b)=>sims[b]!-sims[a]!);
 const across=(i:number)=>{const v=unit(data,i),s=sims[i]!;for(let k=0;k<dim;k++)v[k]=v[k]!-s*u[k]!;return v;};
 const near=order.slice(0,NEAR).map(across),mean=new Float64Array(dim);
 for(const v of near)for(let k=0;k<dim;k++)mean[k]=mean[k]!+v[k]!/near.length;
 for(const v of near)for(let k=0;k<dim;k++)v[k]=v[k]!-mean[k]!;
 const axes:Vec[]=[];
 for(let a=0;a<2;a++){
  let axis:Vec=normalise(Float64Array.from({length:dim},(_,k)=>Math.sin(k*(a+1)+1)));
  for(let step=0;step<60;step++){
   const next=new Float64Array(dim);
   for(const v of near){const s=dot(v,axis);for(let k=0;k<dim;k++)next[k]=next[k]!+s*v[k]!;}
   for(const done of axes){const s=dot(next,done);for(let k=0;k<dim;k++)next[k]=next[k]!-s*done[k]!;}
   axis=normalise(next);
  }
  axes.push(axis);
 }
 const angle=(i:number)=>{const v=across(i);for(let k=0;k<dim;k++)v[k]=v[k]!-mean[k]!;return Math.atan2(dot(v,axes[1]!),dot(v,axes[0]!));};
 // A few hundred unlabelled words show how crowded the space is.
 return {sims,angle,field:[...order.slice(1,120),...order.slice(120).filter((_,i)=>i%13===0)]};
}
export const MAP=400,REACH=188;
/** Radius on the map for a closeness between -0.2 and 1. The rings show the same scale. */
export const radius=(sim:number)=>REACH*Math.min(1,Math.max(0,(1-sim)/1.2))**.8;
export const place=(sim:number,angle:number)=>({x:MAP/2+radius(sim)*Math.cos(angle),y:MAP/2-radius(sim)*Math.sin(angle)});

export type Mark={word:string;x:number;y:number};
export type Label={x:number;y:number;anchor:'start'|'end'|'middle'}|null;
/** Greedy labels, in priority order: the first free spot around each dot, or no label at all. `size` is the font size; `blocked` holds boxes to keep clear. */
export type Box=[number,number,number,number];
export function placeLabels(marks:readonly Mark[],size:number,blocked:readonly Box[]=[]):Label[] {
 const taken:Box[]=[...marks.map<Box>(m=>[m.x-7,m.y-7,m.x+7,m.y+7]),...blocked];
 return marks.map((m,i)=>{
  const w=m.word.length*size*.6,h=size;
  const spots:[number,number,'start'|'end'|'middle'][]=[[m.x+11,m.y+h*.35,'start'],[m.x-11,m.y+h*.35,'end'],[m.x,m.y-12,'middle'],[m.x,m.y+12+h*.75,'middle']];
  for(const [x,y,anchor] of spots){
   const left=anchor==='start'?x:anchor==='end'?x-w:x-w/2,box:Box=[left,y-h*.8,left+w,y+h*.25];
   if(box[0]<2||box[2]>MAP-2||box[1]<2||box[3]>MAP-2)continue;
   if(taken.some((b,j)=>j!==i&&b[0]<box[2]&&b[2]>box[0]&&b[1]<box[3]&&b[3]>box[1]))continue;
   taken.push(box);return {x,y,anchor};
  }
  return null;
 });
}

export type Sum={point:Vec;results:{word:string;sim:number;input:boolean}[]};
/** a - b + c over unit vectors, and the words nearest the answer, inputs marked. */
export function calculate(data:VectorData,a:string,b:string,c:string,count=6):Sum {
 const [x,y,z]=[a,b,c].map(w=>unit(data,data.index.get(w)!)) as [Vec,Vec,Vec];
 const point=x.map((v,k)=>v-y[k]!+z[k]!),sims=similarities(data,point);
 const results=Array.from(sims.keys()).sort((i,j)=>sims[j]!-sims[i]!).slice(0,count+3).map(i=>({word:data.words[i]!,sim:sims[i]!,input:[a,b,c].includes(data.words[i]!)}));
 return {point,results};
}
