import '../../i18n/preact';
import '../../styles/games/zero-counts.css';
import {useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {markPlayed} from '../../lib/progress';
import {CRASHES_NEEDED,MAX_RESERVE,ORDER_SIZE,bestReserve,counts,crashes,cupBits,drinkProbability,drinks,evening,eveningBits,goodEstimate,newWhenCovered,orderBits,orderKey,pastOrders,seenTotal,zeroStars,type Drink} from './zero-game';
const slug='zero-counts';
const bitsText=(bits:number)=>bits===Infinity?'∞':bits.toFixed(1);
const pctText=(p:number)=>`${Math.round(p*1000)/10}%`;
type Served={order:Drink[];bits:number;repeat:boolean};
// One column per drink. The dashed outline is what the plain counts gave it; the tallest share the axis needs is 60%.
const Column=({drink,reserve}:{drink:Drink;reserve:number})=><span class="zero-column" aria-hidden="true"><i class="zero-was" style={`--h:${counts[drink]/seenTotal/.6}`}/><i style={`--h:${drinkProbability(drink,reserve)/.6}`}/></span>;
const X=(r:number)=>30+r/MAX_RESERVE*280,Y=(bits:number)=>18+(Math.min(bits,48)-35)/13*104;
const curve=Array.from({length:50},(_,i)=>(i+1)/100);
export default function ZeroToy(){
 const [tray,setTray]=useState<Drink[]>([]);
 const [broken,setBroken]=useState<Drink[][]>([]);
 const [last,setLast]=useState<Served|null>(null);
 const [reserve,setReserve]=useState(0);
 const [covered,setCovered]=useState<number[]>([]);
 const [locked,setLocked]=useState(false);
 const played=useRef(false),firstDrink=useRef<HTMLButtonElement>(null);
 const touch=()=>{if(!played.current){played.current=true;markPlayed(slug);}};
 const rescuing=broken.length>=CRASHES_NEEDED,pct=Math.round(reserve*100),root=useRef<HTMLDivElement>(null);
 usePart(root,rescuing);
 const add=(d:Drink)=>{touch();setLast(null);setTray(t=>t.length<ORDER_SIZE?[...t,d]:t);};
 const serve=()=>{
  if(tray.length<ORDER_SIZE)return;
  const bits=orderBits(tray,0),repeat=bits===Infinity&&broken.some(o=>orderKey(o)===orderKey(tray));
  setLast({order:tray,bits,repeat});
  if(crashes(tray)&&!repeat)setBroken(b=>[...b,tray]);
  setTray([]);
 };
 const cover=(i:number)=>setCovered(list=>[...list.filter(x=>x!==i),i]);
 const replay=()=>{setTray([]);setBroken([]);setLast(null);setReserve(0);setCovered([]);setLocked(false);requestAnimationFrame(()=>firstDrink.current?.focus());};
 const bits=eveningBits(reserve),good=Math.round(goodEstimate*100),off=Math.abs(pct-Math.round(bestReserve*100));
 const result:GameResult={slug,
  headline:pct===0?'You set nothing aside, and the first juice crashed it.':`You set aside ${pct}%. The evening cost ${bitsText(bits)} bits.`,
  detail:pct>Math.round(bestReserve*100)
   ?`You kept too much back, so the drinks it had already seen looked less likely than they were. Good’s clue says ${good}%, because one of the ten orders was a drink seen only once.`
   :pct===Math.round(bestReserve*100)
   ?`That is the best amount. Good’s clue says ${good}% too, because one of the ten orders was a drink seen only once.`
   :`You kept too little back, so each new drink came as an expensive surprise. Good’s clue says ${good}%, because one of the ten orders was a drink seen only once.`,
  idea:'Good’s 1953 paper gave counters this way to save room for things they have never seen.',
  score:{value:off,label:'Points away from the best reserve'},stars:zeroStars(reserve),
  shareText:pct===0?'I kept no chance for the unexpected, and one glass of juice broke my word counter.':`How much chance should a counter keep for things it has never seen? I said ${pct}% before the doors opened. The best was ${Math.round(bestReserve*100)}%.`};
 const lastCover=covered.at(-1),coveredNew=covered.filter(newWhenCovered).length;
 const status=locked?'The evening is over.':rescuing?'Now save it: how much should it set aside?':`Crashes: ${broken.length} / 3`;
 return <div class="zero-game" ref={root}>
  <GoalBar goal={rescuing?'Set aside some chance for new drinks before you know what tonight’s guests will order.':'Crash the counter with 3 different orders it has never seen.'} status={status}/>
  {!rescuing&&<>
   <p class="zero-seen">After “please bring”, the counter has seen 10 orders: <span dir="ltr">tea 6 · coffee 3 · cocoa 1</span>.</p>
   <div class="zero-menu" role="group" aria-label="Menu">
    {drinks.map((d,i)=><button type="button" key={d} ref={i===0?firstDrink:null} class={counts[d]?'':'is-unseen'} disabled={tray.length>=ORDER_SIZE} onClick={()=>add(d)}><Column drink={d} reserve={0}/><b dir="ltr">{d}</b><span dir="ltr">{pctText(counts[d]/seenTotal)}</span></button>)}
   </div>
   <div class="zero-tray">
    <ol class="zero-cups" aria-label="Your order">
     {Array.from({length:ORDER_SIZE},(_,i)=>{const d=tray[i];return <li key={i}>{d?<button type="button" aria-label={`Remove ${d}`} onClick={()=>setTray(t=>t.filter((_,j)=>j!==i))}><span dir="ltr">{d}</span><span aria-hidden="true">×</span></button>:<span class="zero-empty">Cup {i+1}</span>}</li>;})}
    </ol>
    <button type="button" class="game-btn is-primary" disabled={tray.length<ORDER_SIZE} onClick={serve}>Serve the order</button>
   </div>
  </>}
  {!locked&&<div class="zero-readout" role="status">{last&&(last.repeat?<p class="zero-verdict">It already crashed on those drinks. Try a different mix.</p>:<>
   <p class={`zero-verdict${last.bits===Infinity?' is-crash':''}`} key={orderKey(last.order)+broken.length}>{last.bits===Infinity?'Crash: ∞ bits of surprise.':`It survived: ${last.bits.toFixed(1)} bits of surprise.`}</p>
   <ul class="zero-cups-math" dir="ltr" aria-hidden="true">{last.order.map((d,i)=>{const b=cupBits(d,0);return <li key={i}><span>{d}</span><span>{pctText(drinkProbability(d,0))}</span><i class={b===Infinity?'is-endless':''} style={`--w:${Math.min(b/5,1)}`}/><b>{bitsText(b)}</b></li>;})}</ul>
   <p class="zero-why">A bit measures surprise. A drink with a 1 in 2 chance is worth 1 bit, 1 in 4 is 2 bits, 1 in 8 is 3. With no chance at all, the count never stops.</p>
  </>)}</div>}
  {!rescuing&&<ol class="zero-cracks" aria-label="Crashes">{Array.from({length:CRASHES_NEEDED},(_,i)=>{const o=broken[i];return <li key={i} class={o?'is-broken':''}>{o?<span dir="ltr">{o.join(' · ')}</span>:<span>Crash {i+1}</span>}</li>;})}</ol>}
  {rescuing&&!locked&&<div class="zero-rescue">
   <p>One zero ruins a whole order. So take a little chance away from the drinks it knows and keep it for the ones it doesn’t. The doors open in a minute and nobody has ordered yet. How much is enough?</p>
   <p class="zero-question">A clue: cover one order. Would the other nine have known that drink?</p>
   <div class="zero-past" role="group" aria-label="The ten orders so far">{pastOrders.map((d,i)=>{const tried=covered.includes(i);return <button type="button" key={i} aria-pressed={lastCover===i} class={tried?(newWhenCovered(i)?'is-new':'is-known'):''} onClick={()=>cover(i)}><span dir="ltr">{d}</span></button>;})}</div>
   <p class="zero-clue" role="status">{lastCover===undefined?'Tap an order to cover it.':<><b>{newWhenCovered(lastCover)?'Cover it, and that drink is unknown.':'The other nine know it.'}</b> {`New when covered: ${coveredNew} of ${covered.length} tried.`}</>}</p>
   <ul class="zero-menu is-still" aria-label="Chance of each drink">{drinks.map(d=><li key={d} class={counts[d]?'':'is-unseen'}><Column drink={d} reserve={reserve}/><b dir="ltr">{d}</b><span dir="ltr">{pctText(drinkProbability(d,reserve))}</span></li>)}</ul>
   <div class="zero-slider">
    <label for="zero-reserve">Set aside for new drinks</label><output for="zero-reserve" dir="ltr">{`${pct}%`}</output>
    <input id="zero-reserve" type="range" min="0" max={MAX_RESERVE*100} step="1" value={pct} aria-valuetext={`${pct}% for new drinks, ${100-pct}% for the ones it knows`} onInput={e=>setReserve(Number((e.target as HTMLInputElement).value)/100)}/>
   </div>
   <button type="button" class="game-btn is-primary" onClick={()=>setLocked(true)}>{`Lock in ${pct}% and open the doors`}</button>
  </div>}
  {locked&&<>
   <p class="zero-question">{`Tonight: ${evening.length} cups`}</p>
   <ol class="zero-evening" dir="ltr" aria-label="Tonight’s orders">{evening.map((d,i)=><li key={i} class={counts[d]?'':'is-new'}><span>{d}</span><b>{bitsText(cupBits(d,reserve))}</b></li>)}</ol>
   <figure class="zero-curve">
    <svg viewBox="0 0 320 160" role="img" aria-label={`Total surprise for every reserve from 1% to 50%. It is lowest at ${Math.round(bestReserve*100)}%.${pct?` Yours was ${pct}%.`:''}`}>
     <path d="M30 14V126H314" class="zero-axis"/>
     <path d={curve.map((r,i)=>`${i?'L':'M'}${X(r).toFixed(1)} ${(144-Y(eveningBits(r))).toFixed(1)}`).join('')} class="zero-line"/>
     <circle cx={X(goodEstimate)} cy={144-Y(eveningBits(goodEstimate))} r="6" class="zero-good"/>
     <path d={`M${X(goodEstimate)} 58V${144-Y(eveningBits(goodEstimate))-8}`} class="zero-drop"/><text x={X(goodEstimate)-14} y="52">{`Good’s clue ${good}%`}</text>
     {pct>0&&<><path d={`M${X(reserve)} ${144-Y(bits)}V126`} class="zero-drop"/><rect x={X(reserve)-6} y={144-Y(bits)-6} width="12" height="12" class="zero-yours"/></>}
     <text x={Math.min(290,Math.max(50,X(reserve)))} y="144" text-anchor="middle" class="zero-you">{`You ${pct}%`}</text>
     <text x="314" y="157" text-anchor="end">Set aside →</text><text x="36" y="12">More surprise ↑</text>
    </svg>
    <figcaption>Keep too little and every new drink is a shock. Keep too much and the regulars cost more every time.</figcaption>
   </figure>
   <ResultCard result={result} onReplay={replay}/>
  </>}
  <p class="toy-note">{locked?'The orders are invented. The evening is a fixed list with one new cup in ten, the rate Good’s clue predicts. A real evening would wander around it.':'The orders are invented, and tonight’s list was fixed before you started.'}</p>
 </div>;
}
