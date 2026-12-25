import type {Run} from './induction-net';
// The drawing: letters in a row, layer 1's notes under them, layer 2's look above them, and the slot for the next letter.
// A black pair is a match (the letter being read, and the note that names it). A lime pair is a copy.
/** A quiet look is context, drawn thin; the look being asked about is as thick as its weight. */
export type Look={from:number;to:number;weight:number;quiet?:boolean};
export type BoardProps={
 result:Run;
 label:string;
 /** Lines above the letters (layer 2) and below them (layer 1). */
 above?:Look[];below?:Look[];
 notes?:boolean;
 /** Place whose note matches the letter being read. */
 match?:number|undefined;
 /** Place whose letter is copied into the next slot. */
 copy?:number|undefined;
 next?:string|undefined;
 picked?:number;
 /** Keep the space for lines and notes even when there are none yet. */
 roomy?:boolean;
 onPick?:(place:number)=>void;
};
const START=40,LETTER=40,NEXT=40,TOP=86,NOTES=54,CAPTION=18;
const lineWidth=(look:Look)=>look.quiet?1.75:1+5*look.weight;
export default function InductionBoard({result,label,above=[],below=[],notes=false,match,copy,next,picked,roomy=false,onPick}:BoardProps){
 const letters=result.text.split(''),last=letters.length,width=START+LETTER*last+NEXT;
 const x=(place:number)=>place===0?START/2:START+LETTER*(place-.5),nextX=width-NEXT/2+2;
 const arc=(from:number,to:number,base:number,sign:number,reach:number)=>{const h=Math.min(reach,18+Math.abs(from-to)*.42);return {d:`M${from} ${base}C${from} ${base-sign*h*1.33} ${to} ${base-sign*h*1.33} ${to} ${base}`,peak:base-sign*h};};
 const tip=(look:Look,at:number,base:number,sign:number)=>{const w=look.quiet?3.5:6;return <path class="ih-tip" d={`M${at-w} ${base-sign*(w*1.7+1)}H${at+w}L${at} ${base-sign}Z`}/>;};
 const line=(look:Look,side:'above'|'below')=>{
  const sign=side==='above'?1:-1,base=side==='above'?TOP:0;
  if(look.from===look.to)return <g><path d={`M${x(look.to)-7} ${base}v${-sign*14}h14v${sign*14}`} style={{strokeWidth:lineWidth(look)}}/>{tip(look,x(look.to)+7,base,sign)}</g>;
  const to=x(look.to)+(look.to===0?0:6),{d}=arc(x(look.from),to,base,sign,side==='above'?52:15);
  return <g><path d={d} style={{strokeWidth:lineWidth(look)}}/>{tip(look,to,base,sign)}</g>;
 };
 const main=above.find(look=>!look.quiet&&look.from===last&&look.from!==look.to&&look.weight>.4);
 const mainAt=main&&{x:(x(last)+x(main.to)+6)/2,y:arc(x(last),x(main.to)+6,TOP,1,52).peak};
 // Rows with nothing in them take no space.
 const top=roomy||above.length||copy!==undefined?TOP:8,under=roomy||below.length||notes?NOTES:CAPTION;
 return <div class="ih-frame" role="group" aria-label={label} dir="ltr">
  <div class="ih-board" style={`--w:${width};max-inline-size:${Math.min(620,width*2)}px`}><div class="ih-board-in">
   <svg class="ih-lines" viewBox={`0 ${TOP-top} ${width} ${top}`} aria-hidden="true">
    {copy!==undefined&&<g class="ih-copy"><path d={arc(x(copy)-7,nextX,TOP-2,1,78).d}/><path class="is-core" d={arc(x(copy)-7,nextX,TOP-2,1,78).d}/><path class="is-tip" d={`M${nextX-9} ${TOP-13}L${nextX} ${TOP-1}L${nextX+9} ${TOP-13}Z`}/></g>}
    {above.map(look=>line(look,'above'))}
    {main&&mainAt&&<g class="ih-weight"><rect x={mainAt.x-17} y={mainAt.y-9} width="34" height="18" rx="9"/><text x={mainAt.x} y={mainAt.y+4.5} text-anchor="middle">{`${Math.round(main.weight*100)}%`}</text></g>}
   </svg>
   <div class="ih-tiles" style={`grid-template-columns:${START}fr repeat(${last},${LETTER}fr) ${NEXT}fr`}>
    {['',...letters].map((letter,place)=>{
     const kind=`ih-tile${place===0?' is-start':''}${place===last?' is-reading':''}${place===copy?' is-copied':''}${place===picked?' is-picked':''}`;
     const name=place===0?'Start marker':`Letter ${place}, ${letter}`;
     return onPick?<button type="button" class={kind} aria-label={name} onClick={()=>onPick(place)}><span translate={false}>{letter}</span></button>
      :<span class={kind} role="img" aria-label={name}><span translate={false}>{letter}</span></span>;
    })}
    <span class={`ih-tile is-next${next?' is-known':''}${copy!==undefined?' is-copied':''}`} role="img" aria-label={next?`Next letter, ${next}`:'Next letter, not shown yet'}><span translate={false}>{next??'?'}</span></span>
   </div>
   <svg class="ih-lines" viewBox={`0 0 ${width} ${under}`} aria-hidden="true">
    <g class="ih-caption"><text x={x(0)} y="14" text-anchor="middle">start</text><text x={nextX} y="14" text-anchor="middle">next</text></g>
    {below.map(look=>line(look,'below'))}
    {notes&&result.notes.map((note,place)=>note&&<g class={`ih-note${place===match?' is-match':''}`}>
     <path d={`M${x(place-1)+4} 2C${x(place-1)+4} 16 ${x(place)-6} 8 ${x(place)-6} 22`}/>
     <path class="is-tag" d={`M${x(place)-13} 28L${x(place)-6} 21H${x(place)+13}V47H${x(place)-13}Z`}/>
     <text x={x(place)} y="40" text-anchor="middle">{note}</text></g>)}
   </svg>
  </div></div>
 </div>;
}
