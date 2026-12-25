import '../../i18n/preact';
import '../../styles/games/attention.css';
import {Fragment} from 'preact';
import {useEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {markPlayed} from '../../lib/progress';
import {W1,withWords} from '../sentence/words';
import {alignments,bestShare,heaviest,lookStars,share,steps,type Alignment} from './alignments';

const percent=(weight:number)=>`${Math.round(weight*100)}%`;

/** Every look so far, one row per French word: the paper's Figure 3 growing as you play. */
function LookMap({item,rows,picks}:{item:Alignment;rows:number;picks:Record<number,number>}) {
  return <figure class="att-map">
    <figcaption>Every look so far. One row per French word; the stronger the square, the bigger the share.</figcaption>
    <div class="att-grid" dir="ltr" style={`--cols:${item.en.length}`} role="img" aria-label={`Heaviest looks: ${item.fr.slice(0,rows).map((word,row)=>`${word} → ${item.en[heaviest(item,row)[0]!.i]}`).join(', ')}`}>
      <span/>{item.en.map((word,i)=><span class="att-col" key={`c${i}`} lang="en" translate={false}>{word}</span>)}
      {item.fr.slice(0,rows).map((word,row)=><Fragment key={`r${row}`}>
        <span class="att-row" lang="fr" translate={false}>{word}</span>
        {item.weights[row]!.map((weight,i)=><span key={`${row}-${i}`} class={`att-cell ${picks[row]===i?'is-mine':''}`} style={`--w:${weight}`}/>)}
      </Fragment>)}
    </div>
  </figure>;
}

export default function SourceAttentionToy() {
  const [round,setRound]=useState(0);
  const [at,setAt]=useState(alignments[0]!.from);
  const [pick,setPick]=useState<number|null>(null);
  const [picks,setPicks]=useState<Record<number,number>>({});
  const [caught,setCaught]=useState(0);
  const [count,setCount]=useState(0);
  const [done,setDone]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  usePart(root,round);
  const played=useRef(false),moved=useRef(false),line=useRef<HTMLParagraphElement>(null),nextButton=useRef<HTMLButtonElement>(null);
  const item=alignments[round]!,looking=pick!==null,over=at>=item.to,last=round===alignments.length-1;
  useEffect(()=>{if(!moved.current)return;if(looking)nextButton.current?.focus({preventScroll:true});else line.current?.focus({preventScroll:true});},[at,looking]);
  const guess=(i:number)=>{
    if(looking||over)return;
    if(!played.current){played.current=true;markPlayed('attention');}
    moved.current=true;setPick(i);setPicks({...picks,[at]:i});setCaught(c=>c+item.weights[at]![i]!);setCount(c=>c+1);
  };
  const next=()=>{moved.current=true;
    if(over){if(last){setDone(true);return;}setRound(r=>r+1);setAt(alignments[round+1]!.from);setPicks({});return;}
    setPick(null);setAt(at+1);
  };
  const replay=()=>{moved.current=false;setRound(0);setAt(alignments[0]!.from);setPick(null);setPicks({});setCaught(0);setCount(0);setDone(false);};
  const written=over?item.fr.length:at+(looking?1:0);
  const weights=looking?item.weights[at]!:undefined;
  const result:GameResult={
    slug:'attention',
    headline:`My guesses caught ${share(caught,count)}% of a translator’s attention.`,
    detail:lookStars(caught)>=2
      ?`You jumped when the French word order jumped. The best guess for every word catches ${bestShare}%, because the network often splits its look.`
      :`French says “area economic European”, so the look has to jump around. The best guess for every word catches ${bestShare}%, because the network often splits its look.`,
    idea:'This is what the paper changed: the translator no longer works from one fixed note, but looks back at the whole sentence for each word it writes.',
    score:{value:share(caught,count),max:bestShare,label:'% caught'},
    stars:lookStars(caught),
    shareText:`I guessed where a 2014 translation network looked before each French word and caught ${share(caught,count)}% of its attention. The weights are read off the paper’s own figure. Where would you look?`,
  };
  return <div class="att-game" ref={root}>
    <GoalBar goal="Predict which English word the network looks at before it writes each French word." status={done?'Finished':`Sentence ${round+1} / ${alignments.length} · guess ${Math.min(count+(looking||over?0:1),steps)} / ${steps}`} score={{value:share(caught,count),label:'% caught'}}/>
    {done?<><ResultCard result={result} onReplay={replay}/><LookMap item={alignments[0]!} rows={alignments[0]!.fr.length} picks={{}}/></>:<>
      <p class="att-line" tabIndex={-1} ref={line} aria-live="polite">{over?'The network finished the sentence by itself.':looking?`You caught ${percent(weights![pick]!)} of this look.`:<>{withWords(`It is about to write “${W1}”. Which English word will it look at? Tap one.`,item.fr[at]!)}</>}</p>
      <div class="att-french" dir="ltr" lang="fr" role="group" aria-label="French sentence">
        {item.fr.slice(0,over?undefined:item.to).map((word,row)=>{const known=row<written;return <span key={row} class={row===at&&!over?known?'is-new':'is-now':known?'':'is-ahead'}><b translate={false}>{word}</b><small lang="en" translate={false} aria-hidden={!known}>{known?item.gloss[row]:row===at?'?':'\u00a0'}</small></span>;})}
        {!over&&<span class="is-ahead" aria-hidden="true"><b>…</b></span>}
      </div>
      <div class="att-english" dir="ltr" lang="en" role="group" aria-label="English sentence">
        {item.en.map((word,i)=><button type="button" key={i} class={`${looking&&pick===i?'is-mine':''} ${looking&&heaviest(item,at)[0]!.i===i?'is-top':''}`} disabled={looking||over} onClick={()=>guess(i)}>
          <span translate={false}>{word}</span>
          <span class="att-beam" aria-hidden="true"><i style={`--w:${weights?weights[i]:0}`}/></span>
          {weights&&weights[i]!>=.05&&<b>{percent(weights[i]!)}</b>}
        </button>)}
      </div>
      <p class="att-blend">{looking&&<><span dir="ltr">{heaviest(item,at).slice(0,3).map(({weight,i})=>`${percent(weight)} ${item.en[i]}`).join(' + ')}</span> <span>{heaviest(item,at).length>3?'and a little of others, mixed into one read':'mixed into one read'}</span></>}</p>
      {looking&&item.notes[at]&&<p class="att-note">{item.notes[at]}</p>}
      <div class="att-actions">{(looking||over)&&<button type="button" ref={nextButton} class="game-btn is-primary" onClick={next}>{over?(last?'See my score':'Next sentence'):at+1===item.to?'Let it finish':'Next word'}</button>}</div>
      {written>0&&<LookMap item={item} rows={written} picks={picks}/>}
      <p class="toy-note">These are the network’s own weights, approximate: we measured the grey level of each square in Figure 3 of the paper, where black is 0 and white is 1. No translator runs here.</p>
    </>}
  </div>;
}
