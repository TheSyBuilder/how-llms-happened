import '../../i18n/preact';
import '../../styles/games/guess.css';
// One labelled slider for a number the player commits to before a reveal.
export default function Guess({id,label,value,min=0,max=100,unit='%',disabled=false,onInput}:{id:string;label:string;value:number;min?:number;max?:number;unit?:string;disabled?:boolean;onInput:(value:number)=>void}){
 return <div class="guess">
  <label for={id}>{label}</label><output for={id}>{`${value}${unit}`}</output>
  <input id={id} type="range" min={min} max={max} step={1} value={value} disabled={disabled} aria-valuetext={`${value}${unit}`} onInput={e=>onInput(+e.currentTarget.value)}/>
 </div>;
}
