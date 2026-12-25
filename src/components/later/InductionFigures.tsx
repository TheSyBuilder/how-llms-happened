import '../../i18n/preact';
import '../../styles/games/induction-heads.css';
import InductionBoard from './InductionBoard';
import {looksAt,run} from './induction-net';

/** The circuit in three snapshots, computed by the same network the game runs. */
export function InductionSteps(){
 const result=run('bluebl'),place=looksAt(result,'induction')[0]!,next=result.next[0]!.letter;
 const look={from:result.text.length,to:place,weight:result.patterns.induction.at(-1)![place]!};
 return <figure class="ih-steps">
  <div><InductionBoard roomy result={result} label="Step 1: each letter carries a note naming the letter before it" notes/><p><b>1. Note.</b> A head in the first layer pins to each letter the one before it.</p></div>
  <div><InductionBoard roomy result={result} label="Step 2: the last letter, l, finds the note that says l" notes match={place} above={[look]}/><p><b>2. Match.</b> A head in the second layer reads “l” and looks for a note that says “l”.</p></div>
  <div><InductionBoard roomy result={result} label="Step 3: the letter standing there, u, is copied into the next slot" notes match={place} copy={place} above={[look]} next={next}/><p><b>3. Copy.</b> It copies the letter standing there. Next comes “u”.</p></div>
  <figcaption>Drawn from the network in the game. The percentage is the softmax weight of that look.</figcaption>
 </figure>;
}

/** The paper's own numbers. Blocks, not a curve, because the text gives two levels and a window. */
export function InductionEvidence(){
 const x=(billions:number)=>44+billions*29.6,y=(nats:number)=>196-nats*360;
 return <figure class="ih-evidence">
  <p class="ih-evidence-title">Real models: the jump, and what appeared with it</p>
  <svg viewBox="0 0 350 250" role="img" aria-label="In-context learning during training, as the paper reports it. Before about 2.5 billion training tokens: less than 0.15. Induction heads form between about 2.5 and 5 billion tokens. After that: roughly 0.4, for the rest of training.">
   <rect class="ih-window" x={x(2.5)} y="22" width={x(5)-x(2.5)} height="174"/>
   <text x={x(3.75)} y="14" text-anchor="middle" class="is-strong">Induction heads form</text>
   <path class="ih-before" d={`M${x(0)} 196V${y(.15)}H${x(2.5)}`}/>
   <rect class="ih-after" x={x(5)} y={y(.4)} width={x(10)-x(5)} height={196-y(.4)}/>
   <path class="ih-jump" d={`M${x(3.75)} ${y(.12)}V${y(.36)}M${x(3.75)-9} ${y(.33)}L${x(3.75)} ${y(.36)}L${x(3.75)+9} ${y(.33)}`}/>
   <text x={x(1.25)} y={y(.15)-22} text-anchor="middle">less than</text><text x={x(1.25)} y={y(.15)-7} text-anchor="middle" class="is-strong">0.15</text>
   <text x={x(7.5)} y={y(.22)} text-anchor="middle" class="on-accent">roughly</text><text x={x(7.5)} y={y(.22)+18} text-anchor="middle" class="on-accent is-strong">0.4</text>
   <path class="ih-axis" d={`M${x(0)} 22V196H346`}/>
   {[0,.2,.4].map(n=><text x={x(0)-6} y={y(n)+4} text-anchor="end">{String(n)}</text>)}
   {[0,2.5,5,10].map(b=><text x={x(b)} y="213" text-anchor={b===10?'end':'middle'}>{String(b)}</text>)}
   <text x={x(5)} y="237" text-anchor="middle">Billions of training tokens</text>
  </svg>
  <figcaption>Height is in-context learning: how much lower a model’s error is at the 500th token of a text than at the 50th. A token is a word or a piece of one. Numbers from Olsson et al. (2022), who studied 34 models. We drew the levels stated in their text, not their curves. Models with only one layer never made the jump.</figcaption>
 </figure>;
}
