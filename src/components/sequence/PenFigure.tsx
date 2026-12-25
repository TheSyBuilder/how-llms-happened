import '../../i18n/preact';
import '../../styles/games/graves.css';
import {useEffect,useRef,useState} from 'preact/hooks';
import {inkWidth,letters,penAt,penText,windowAt} from './pen';

const margin=26,rowHeight=17,mapTop=128,columns=72;
const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const trace=Array.from({length:columns},(_,c)=>({at:(c+.5)/columns,look:windowAt((c+.5)/columns)}));

/** Pen strokes on top, the window over the text above them, and the path the window has taken below. */
export default function PenFigure() {
  const [progress,setProgress]=useState(.42);
  const [writing,setWriting]=useState(false);
  const [nib,setNib]=useState<{x:number;y:number}|null>(null);
  const inks=useRef<(SVGPathElement|null)[]>([]);
  const pen=penAt(progress),look=windowAt(progress);
  useEffect(()=>{
    if(!writing)return undefined;
    if(progress>=1){setWriting(false);return undefined;}
    const timer=setTimeout(()=>setProgress(value=>Math.min(1,value+(reduced()?.25:.006))),reduced()?700:40);
    return ()=>clearTimeout(timer);
  },[writing,progress]);
  useEffect(()=>{
    const path=inks.current[pen.index];
    if(!path||pen.part>=1){setNib(null);return;}
    const point=path.getPointAtLength(path.getTotalLength()*pen.part),letter=letters[pen.index]!,angle=letter.tilt*Math.PI/180;
    setNib({x:margin+letter.x+point.x*Math.cos(angle)-point.y*Math.sin(angle),y:108+point.x*Math.sin(angle)+point.y*Math.cos(angle)});
  },[progress]);
  return <figure class="pen">
    <p class="pen-title">The same loop, with a pen</p>
    <div class="pen-text" role="img" aria-label={`The text “${penText}”. The window is on letter ${pen.index+1} of ${letters.length}.`}>{letters.map((letter,i)=><span key={i} translate={false}><i style={`--w:${look[i]}`}/>{letter.char===' '?'\u00a0':letter.char}</span>)}</div>
    <svg viewBox={`0 0 ${margin+inkWidth+8} ${mapTop+letters.length*rowHeight+4}`} aria-hidden="true">
      {letters.map((letter,i)=>{const done=i<pen.index?1:i===pen.index?pen.part:0;return letter.path&&<g key={i} transform={`translate(${margin+letter.x} 108) rotate(${letter.tilt})`}>
        <path class="ghost" d={letter.path}/>
        <path class="ink" ref={element=>{inks.current[i]=element;}} d={letter.path} pathLength={1} stroke-dasharray={`${done} 2`} style={done?undefined:'visibility:hidden'}/>
        {letter.second&&done===1&&<path class="ink" d={letter.second}/>}
      </g>;})}
      {nib&&<circle class="nib" cx={nib.x} cy={nib.y} r="7"/>}
      <rect class="map" x={margin} y={mapTop} width={inkWidth} height={letters.length*rowHeight}/>
      {letters.map((letter,i)=><text key={i} x={margin-8} y={mapTop+i*rowHeight+13} text-anchor="end">{letter.char}</text>)}
      {trace.filter(column=>column.at<=progress).flatMap(({at,look:weights})=>weights.map((weight,row)=>weight>.06&&<rect key={`${at}-${row}`} class="look" x={margin+at*inkWidth-inkWidth/columns/2} y={mapTop+row*rowHeight} width={inkWidth/columns+.3} height={rowHeight} opacity={weight.toFixed(2)}/>))}
    </svg>
    <div class="pen-controls">
      <button type="button" class="game-btn" onClick={()=>{if(writing)setWriting(false);else{if(progress>=1)setProgress(0);setWriting(true);}}}>{writing?'Pause':'Write it'}</button>
      <label>Move the pen<input type="range" min="0" max="100" step="1" value={Math.round(progress*100)} onInput={e=>{setWriting(false);setProgress(Number(e.currentTarget.value)/100);}}/></label>
    </div>
    <figcaption>
      <p>In the paper, the network also predicted pen movements. To write a given text, it slid a small window along the letters, and the window told it which letter to draw. The dark trail shows where the window was at each moment. It could only move forward. <a href="/chapters/attention/#play">A year later, a translator learned to look anywhere.</a></p>
      <small>Drawn for this site to illustrate Figure 13 of the paper. It is not the network’s output.</small>
    </figcaption>
  </figure>;
}
