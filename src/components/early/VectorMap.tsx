import {useMemo} from 'preact/hooks';
import type {VectorData} from './parse-vectors';
import {MAP,place,placeLabels,radius,type Box,type Space} from './vector-space';
export type Point={i:number;tone?:'latest'|'hint'|'input'|'answer'};
type Props={data:VectorData;space:Space;centre?:string;hidden?:boolean;points:Point[];hot?:number|undefined;onHot?:(i:number|undefined)=>void;label:string};
const RINGS=[75,50,25],SCALE=Math.PI/2;   // the ring numbers run straight up
/** One word in the middle, the rest at their true closeness from it. */
export default function VectorMap({data,space,centre='',hidden=false,points,hot,onHot,label}:Props){
 const dots=useMemo(()=>space.field.map(i=>{const p=place(space.sims[i]!,space.angle(i));return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}h0`;}).join(''),[space]);
 const marks=points.map(point=>({...point,word:data.words[point.i]!,...place(space.sims[point.i]!,space.angle(point.i))}));
 const mid=MAP/2,size=17,half=Math.max(9,centre.length*size*.3),first=marks.findIndex(m=>m.i===hot);
 // The pointed-at word is labelled first, so it always gets a spot.
 const order=first>0?[marks[first]!,...marks.filter((_,k)=>k!==first)]:marks;
 const labels=placeLabels(order,size,[hidden?[mid-17,mid-17,mid+17,mid+17]:[mid-half,mid-30,mid+half,mid+9],...RINGS.map<Box>(ring=>{const {x,y}=place(ring/100,SCALE);return [x-10,y-7,x+10,y+7];})]);
 return <figure class="vmap" dir="ltr">
  <svg viewBox={`0 0 ${MAP} ${MAP}`} role="img" aria-label={label}>
   <circle class="vmap-edge" cx={mid} cy={mid} r={radius(-.2)}/>
   {RINGS.map(ring=><g><circle class="vmap-ring" cx={mid} cy={mid} r={radius(ring/100)}/><text class="vmap-scale" x={mid} y={mid-radius(ring/100)+5} text-anchor="middle">{ring}</text></g>)}
   <path class="vmap-field" d={dots}/>
   {order.map(mark=><g key={mark.i} class={`vmap-point is-${mark.tone??'plain'}${mark.i===hot?' is-hot':''}`} onPointerEnter={()=>onHot?.(mark.i)} onPointerLeave={()=>onHot?.(undefined)}>
    {(mark.i===hot||mark.tone==='latest')&&<path d={`M${mid} ${mid}L${mark.x} ${mark.y}`}/>}<circle class="vmap-hit" cx={mark.x} cy={mark.y} r="16"/><circle cx={mark.x} cy={mark.y} r={mark.i===hot?8:6}/></g>)}
   <circle class="vmap-centre" cx={mid} cy={mid} r={hidden?17:9}/>
   {hidden?<text class="vmap-unknown" x={mid} y={mid+7} text-anchor="middle">?</text>:<text class="vmap-name is-centre" x={mid} y={mid-15} text-anchor="middle" translate={false}>{centre}</text>}
   {labels.map((spot,k)=>spot&&<text key={order[k]!.i} class={`vmap-name${order[k]!.i===hot?' is-hot':''}`} x={spot.x} y={spot.y} text-anchor={spot.anchor} translate={false}>{order[k]!.word}</text>)}
  </svg>
 </figure>;
}
