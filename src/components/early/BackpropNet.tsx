import {useRef} from 'preact/hooks';
import {BOTTOM,BOTTOM_BIAS,BOTTOM_OUT,LIGHTS,LIMIT,OUT_BIAS,TOP,TOP_BIAS,TOP_OUT,forward,wayDown,type Net,type Row} from './backprop-game';

// The paper's Figure 1, turned on its side: the row of lights in the middle, one hidden unit above and one
// below, the answer on the right. No two connections cross, so every weight can be read and grabbed.
const lightX=(i:number)=>30+i*46,LIGHT_Y=196,UNIT_X=145,OUT_X=322;
const TOP_Y=44,BOTTOM_Y=348;
type Wire = {id:number; path:string; x:number; y:number; back:string};
const wires:Wire[]=[
 ...Array.from({length:LIGHTS},(_,i)=>{const x=lightX(i),end=UNIT_X+(i-2.5)*21;return [
  {id:TOP+i,path:`M${x} ${LIGHT_Y-17}V126L${end} ${TOP_Y+9}`,x,y:138,back:`M${x-6} 162h12l-6 9z`},
  {id:BOTTOM+i,path:`M${x} ${LIGHT_Y+17}V266L${end} ${BOTTOM_Y-9}`,x,y:254,back:`M${x-6} 230h12l-6 -9z`},
 ];}).flat(),
 {id:TOP_OUT,path:`M204 ${TOP_Y}H${OUT_X}V180`,x:262,y:TOP_Y,back:`M236 ${TOP_Y-6}v12l-9 -6z`},
 {id:BOTTOM_OUT,path:`M204 ${BOTTOM_Y}H${OUT_X}V212`,x:262,y:BOTTOM_Y,back:`M236 ${BOTTOM_Y-6}v12l-9 -6z`},
 {id:TOP_BIAS,path:`M40 ${TOP_Y}H86`,x:34,y:TOP_Y,back:''},
 {id:BOTTOM_BIAS,path:`M40 ${BOTTOM_Y}H86`,x:34,y:BOTTOM_Y,back:''},
 {id:OUT_BIAS,path:'M290 110L311 178',x:288,y:100,back:''},
];
/** “+2.4”, “−0.1” or, close to zero, “−.04”: the sign is always written, so colour is never the only cue. */
export const signed=(value:number)=>{const size=Math.abs(value);return size<.005?'0':`${value<0?'−':'+'}${size<.095?size.toFixed(2).slice(1):size.toFixed(1)}`;};
const slopeText=(slope:number)=>Math.abs(slope)<.0005?'0':`${slope>0?'▼':'▲'}${Math.abs(slope).toFixed(3).slice(1)}`;
export function wireName(id:number):string {
 if(id===TOP_OUT)return 'top unit → answer';
 if(id===BOTTOM_OUT)return 'bottom unit → answer';
 if(id===TOP_BIAS)return 'top unit’s bias';
 if(id===BOTTOM_BIAS)return 'bottom unit’s bias';
 if(id===OUT_BIAS)return 'answer’s bias';
 return id<BOTTOM?`light ${id+1} → top unit`:`light ${id-BOTTOM+1} → bottom unit`;
}
export type NetProps = {
 net:Net; row:Row;
 /** Lets the player switch lights on and off. */
 onLight?:(light:number)=>void;
 /** Act 1: weights can be dragged, and moved with the arrow keys. */
 onWeight?:(id:number,value:number)=>void; onSelect?:(id:number)=>void; selected?:number|undefined; error?:number;
 /** Act 2: lettered connections to choose from; `slopes` replaces the weights once the error is sent back. */
 picks?:number[]; onPick?:(id:number)=>void; slopes?:number[]|undefined; reach?:number;
};
export default function BackpropNet({net,row,onLight,onWeight,onSelect,selected,error=0,picks,onPick,slopes,reach=2}:NetProps){
 const drag=useRef<{id:number;y:number;from:number}|null>(null);
 const signal=forward(net,row),yes=signal.out>.5;
 const most=slopes?Math.max(...slopes.map(Math.abs)):1;
 // With slopes, a line is as thick as its share of the largest gradient; the error reaches the far side second.
 const shown=(id:number)=>!slopes||reach>1||id>=TOP_OUT;
 const look=(id:number)=>{
  if(!slopes)return {width:1.4+Math.min(Math.abs(net[id]!),14)*1.05,way:net[id]!<0?-1:1,none:Math.abs(net[id]!)<.005};
  const slope=shown(id)?slopes[id]!:0,none=Math.abs(slope)<.0005;
  return {width:none?1.4:1.4+Math.abs(slope)/most*13,way:wayDown(slope),none};
 };
 const set=(id:number,value:number)=>onWeight?.(id,Math.round(Math.max(-LIMIT,Math.min(LIMIT,value))*10)/10);
 const keys=(id:number)=>(event:KeyboardEvent)=>{
  const step={ArrowUp:.5,ArrowRight:.5,ArrowDown:-.5,ArrowLeft:-.5,PageUp:3,PageDown:-3}[event.key];
  if(step===undefined&&event.key!=='Home'&&event.key!=='End')return;
  event.preventDefault();set(id,event.key==='Home'?-LIMIT:event.key==='End'?LIMIT:net[id]!+step!);
 };
 const unit=(name:string,y:number,value:number,textY:number)=><g>
  <rect x="78" y={y-15} width="134" height="30" rx="15" class="bp-unit"/>
  <rect x="84" y={y-9} width={Math.max(0,122*value)} height="18" rx={Math.min(9,61*value)} class="bp-level"/>
  <text x="80" y={textY} class="bp-label">{name}</text><text x="210" y={textY} text-anchor="end" class="bp-number">{value.toFixed(2)}</text>
 </g>;
 return <svg class={`bp-net${slopes?' is-back':''}`} viewBox="0 0 360 392" role="group" aria-label="The network">
  <g aria-hidden="true">
   <path d="M145 74V318" class="bp-mirror"/>
   {wires.map(({id,path})=>{const {width,none}=look(id);return !none&&<path key={id} d={path} class="bp-casing" stroke-width={width+2.6}/>;})}
   {wires.map(({id,path})=>{const {width,way,none}=look(id);return <path key={id} d={path} class={`bp-wire ${none?'is-none':way<0?'is-minus':'is-plus'}`} stroke-width={width}/>;})}
   {slopes&&wires.map(({id,back})=>back&&shown(id)&&Math.abs(slopes[id]!)>=.0005&&<path key={id} d={back} class="bp-back"/>)}
   {unit('hidden unit',TOP_Y,signal.top,20)}
   {unit('hidden unit',BOTTOM_Y,signal.bottom,381)}
   <text x="34" y="20" text-anchor="middle" class="bp-label">bias</text><text x="34" y="381" text-anchor="middle" class="bp-label">bias</text><text x="288" y="82" text-anchor="middle" class="bp-label">bias</text>
   <circle cx={OUT_X} cy={LIGHT_Y} r="28" class={`bp-answer${yes?' is-yes':''}`}/>
   <text x={OUT_X} y={LIGHT_Y+1} text-anchor="middle" class={`bp-verdict${yes?' is-yes':''}`}>{yes?'yes':'no'}</text>
   <text x={OUT_X} y={LIGHT_Y+16} text-anchor="middle" class={`bp-number${yes?' is-yes':''}`}>{signal.out.toFixed(2)}</text>
   <text x="312" y="236" text-anchor="end" class="bp-label">mirror?</text>
  </g>
  {row.map((on,i)=>{const x=lightX(i),face=<>
    <rect x={x-23} y={LIGHT_Y-23} width="46" height="46" class="bp-hit"/>
    {on?<path d={`M${x-15} ${LIGHT_Y-15}l-4 -4M${x+15} ${LIGHT_Y-15}l4 -4M${x-15} ${LIGHT_Y+15}l-4 4M${x+15} ${LIGHT_Y+15}l4 4`} class="bp-ray"/>:null}
    <circle cx={x} cy={LIGHT_Y} r="16" class={`bp-light${on?' is-on':''}`}/>
   </>;
   return onLight?<g key={i} class="bp-switch" role="button" tabIndex={0} aria-pressed={!!on} aria-label={`Light ${i+1}`} onClick={()=>onLight(i)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onLight(i);}}}>{face}</g>
    :<g key={i} role="img" aria-label={on?`Light ${i+1} is on`:`Light ${i+1} is off`}>{face}</g>;
  })}
  {wires.map(({id,x,y})=>{
   const {way,none}=look(id),letter=picks?picks.indexOf(id):-1,text=slopes?shown(id)?slopeText(slopes[id]!):'':signed(net[id]!);
   const pill=<>
    <rect x={x-23} y={y-23} width="46" height="46" class="bp-hit"/>
    <rect x={x-20.5} y={y-12} width="41" height="24" rx="12" class={`bp-pill ${none||slopes&&!shown(id)?'is-none':way<0?'is-minus':'is-plus'}${selected===id?' is-selected':''}`}/>
    <text x={x} y={y+4.5} text-anchor="middle" class={`bp-weight${none||slopes&&!shown(id)?' is-none':''}`}>{text}</text>
    {letter>=0&&<><circle cx={x+17} cy={y-14} r="10" class={`bp-tag${selected===id?' is-selected':''}`}/><text x={x+17} y={y-9.8} text-anchor="middle" class={`bp-letter${selected===id?' is-selected':''}`}>{'ABCD'[letter]}</text></>}
   </>;
   if(onWeight)return <g key={id} class="bp-grab" role="slider" tabIndex={0} aria-label={wireName(id)} aria-orientation="vertical" aria-valuemin={-LIMIT} aria-valuemax={LIMIT} aria-valuenow={Math.round(net[id]!*10)/10} aria-valuetext={`${signed(net[id]!)}, error ${error.toFixed(2)}`}
     onKeyDown={keys(id)} onFocus={()=>onSelect?.(id)}
     onPointerDown={event=>{if(event.button)return;onSelect?.(id);drag.current={id,y:event.clientY,from:net[id]!};event.currentTarget.setPointerCapture(event.pointerId);}}
     onPointerMove={event=>{const held=drag.current;if(held?.id===id&&Math.abs(held.y-event.clientY)>2)set(id,held.from+(held.y-event.clientY)*.09);}}
     onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>{pill}</g>;
   // The same choices are real buttons under the drawing, so this is a shortcut for pointers only.
   return <g key={id} aria-hidden="true" class={letter>=0&&onPick?'bp-pick':undefined} onClick={letter>=0&&onPick?()=>onPick(id):undefined}>{pill}</g>;
  })}
 </svg>;
}
