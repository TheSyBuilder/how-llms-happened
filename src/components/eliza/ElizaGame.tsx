import '../../i18n/preact';
import '../../styles/games/eliza.css';
import {useLayoutEffect,useRef,useState} from 'preact/hooks';
import {markPlayed} from '../../lib/progress';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {OPENING,createState,elizaStars,respond,type Reply,type Tell} from './engine';
import {presets} from './presets';

export const SLUG='eliza';
// Chat text is set as escaped HTML so the page's translation hook never rewrites what was typed.
const raw=(text:string)=>({__html:text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
type Line={who:'you'|'eliza';text:string;reply?:Reply};
const tells:{id:Tell;name:string;hint:string}[]=[
 {id:'fallback',name:'Generic fallback',hint:'ELIZA only knows a short list of words. What does it say when none of them turn up?'},
 {id:'reflection',name:'Broken reflection',hint:'It swaps “I” and “you”, cuts your sentence and pastes a piece of it into a ready-made line. Find a sentence that does not survive that.'},
 {id:'repeat',name:'Repeated reply',hint:'Every rule has a few replies and uses them in turn. Some rules have more than others. The stock lines do not count.'},
];
const caughtText:Record<Tell,string>={fallback:'Caught: generic fallback. It found no keyword, so it said something that fits anything.',reflection:'Caught: broken reflection. Swapping pronouns word by word gave',repeat:'Caught: repeated reply. It had already said exactly this.'};
const suggestions=['My mother worries about me.','I am sad.','Are you a computer?'];

const cutText='Caught: broken reflection. It cut your sentence after “I” and pasted the rest, which gave';

export function outcome(messages:number):GameResult{
 return {slug:SLUG,stars:elizaStars(messages),
  headline:messages===1?'You caught ELIZA out in 1 message.':`You caught ELIZA out in ${messages} messages.`,
  detail:elizaStars(messages)===3?'You went straight for the gaps in its rules.':'It answered more than once before it slipped. Look for what its rules cannot handle.',
  idea:'It matched keywords, swapped pronouns and replied from a short list, without understanding a word. Weizenbaum’s 1966 program showed how easily people read meaning into a fluent reply.',
  score:{value:messages,label:'Messages'},
  shareText:messages===1?'I caught ELIZA (1966) out in 1 message.':`I caught ELIZA (1966) out in ${messages} messages.`};
}
function how(reply:Reply){
 if(reply.kind==='memory')return 'No keyword, so it used its memory of something you said earlier.';
 if(reply.kind==='fallback')return `No keyword found. Stock reply ${reply.choice![0]} of ${reply.choice![1]}.`;
 if(reply.kind==='keyword')return `Keyword “${reply.keyword==='xforeign'?'another language':reply.keyword}” found. Reply ${reply.choice![0]} of ${reply.choice![1]} for it.`;
 return '';
}

// How the latest reply was made, in the order the 1966 method makes it.
function Inside({reply,typed}:{reply?:Reply;typed:string}){
 const trace=reply?.trace,word=(text:string)=>raw(text==='i'?'I':text);
 return <section class="eliza-inside" aria-label="Inside ELIZA">
  <h3>Inside ELIZA</h3>
  <ol class={reply?'is-live':''}>
   <li><b>Find a keyword</b>{trace?<p class="eliza-bits" lang="en" dir="ltr">{trace.typed.map((text,i)=><span key={i} class={i===trace.at?'is-key':''} translate={false} dangerouslySetInnerHTML={word(text)}/>)}</p>:reply?<p class="eliza-bits" lang="en" dir="ltr"><span translate={false} dangerouslySetInnerHTML={raw(typed)}/></p>:null}
    <p>{trace?`The lit word picks the rule. Each listed word has a rank for how much it matters. This one has ${reply!.rank}.`:reply?'No word here is on its list.':'It checks each word against a list. The one that matters most picks the rule.'}</p></li>
   <li><b>Cut and swap</b>{trace&&<p class="eliza-bits is-cuts" lang="en" dir="ltr">{trace.cuts.map(([from,to],n)=>to>from&&<span key={n} class={trace.template.includes(`$${n+1}`)?'is-used':''}>{trace.swapped.slice(from,to).map((text,i)=>{const was=trace.typed[from+i]!;return <span key={i} class={was===text?'':'is-swapped'}>{was!==text&&<><s translate={false} dangerouslySetInnerHTML={word(was)}/>{' '}</>}<span translate={false} dangerouslySetInnerHTML={word(text)}/></span>;})}</span>)}</p>}
    <p>{trace?(trace.template.includes('$')?'The dashed piece goes into the reply.':'This rule throws every piece away.'):reply?'Nothing to cut.':'It splits your sentence around the keyword and turns “my” into “your”.'}</p></li>
   <li><b>Fill in a reply</b>{reply&&<p class="eliza-bits is-reply" lang="en" dir="ltr">{trace?trace.template.split(/(\$\d)/).filter(Boolean).map((part,i)=>part[0]==='$'?<span key={i} class="is-used" translate={false} dangerouslySetInnerHTML={raw(trace.swapped.slice(...trace.cuts[Number(part[1])-1]!).join(' ').replace(/\bi\b/g,'I'))}/>:<span key={i} class="is-stock" translate={false}>{part}</span>):<span class="is-stock" translate={false}>{reply.text}</span>}</p>}
    <p>{trace?`Ready-made line ${reply!.choice![0]} of ${reply!.choice![1]} for this rule.`:reply?.kind==='memory'?'It brings back something you said earlier.':reply?`Stock line ${reply.choice![0]} of ${reply.choice![1]}, fit for anything.`:'It drops the piece into a line written in advance.'}</p></li>
  </ol>
 </section>;
}

export default function ElizaGame(){
 const engine=useRef(createState()),log=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 const [lines,setLines]=useState<Line[]>([{who:'eliza',text:OPENING}]);
 const [draft,setDraft]=useState('');
 const [found,setFound]=useState<Partial<Record<Tell,number>>>({});
 const [sent,setSent]=useState(0);
 const [preset,setPreset]=useState(0);
 const caught=tells.filter(tell=>found[tell.id]!==undefined).length,done=caught===3;
 useLayoutEffect(()=>{const node=log.current;if(node)node.scrollTop=node.scrollHeight;},[lines]);

 const send=(text:string)=>{
  text=text.trim();if(!text||done)return;
  if(sent===0)markPlayed(SLUG);
  const reply=respond(text,engine.current),count=sent+1,next={...found};
  for(const tell of reply.tells)next[tell]??=count;
  setLines([...lines,{who:'you',text},{who:'eliza',text:reply.text,reply}]);setSent(count);setFound(next);setDraft('');
 };
 const replay=()=>{engine.current=createState();setLines([{who:'eliza',text:OPENING}]);setFound({});setSent(0);setDraft('');requestAnimationFrame(()=>input.current?.focus());};
 const last=Math.max(0,...Object.values(found).map(Number));
 const latest=lines.at(-1)!,said=lines.at(-2);
 const live=respond(presets[preset]!.message,createState());

 return <div class="eliza-game">
  <GoalBar goal="Catch ELIZA out in all three ways." status={sent===1?'1 message sent':`${sent} messages sent`} score={{value:caught,max:3,label:'Tells caught'}}/>
  <ul class="eliza-tells" aria-label="ELIZA’s tells">
   {tells.map(tell=><li class={found[tell.id]!==undefined?'is-caught':''}>
    <span class="eliza-tell-mark" aria-hidden="true">{found[tell.id]!==undefined?'✓':''}</span>
    <details><summary><span>{tell.name}</span>{found[tell.id]!==undefined&&<span class="eliza-sr">Caught</span>}</summary><p>{tell.hint}</p></details>
   </li>)}
  </ul>
  <div class="eliza-terminal">
   <Inside key={sent} typed={said?.text??''} {...(latest.reply?{reply:latest.reply}:{})}/>
   <div class="eliza-chat">
   <div class="eliza-log" ref={log} tabIndex={0} role="log" aria-live="polite" aria-label="Conversation with ELIZA"><ol class="eliza-lines">
    {lines.map(line=><li class={`eliza-line is-${line.who}`}>
     <span class="eliza-who">{line.who==='you'?'You':'ELIZA'}</span>
     <p class="eliza-text" lang="en" dir="ltr" translate={false} dangerouslySetInnerHTML={raw(line.text)}/>
     {line.reply&&<p class="eliza-how">{how(line.reply)}</p>}
     {line.reply?.tells.map(tell=><p class={`eliza-caught is-${tell}`}>{tell==='reflection'?<>{line.reply!.cut?cutText:caughtText.reflection} <q lang="en" dir="ltr" translate={false}>{line.reply!.broken}</q>.</>:caughtText[tell]}</p>)}
    </li>)}
   </ol></div>
   {done?<ResultCard result={outcome(last)} onReplay={replay}/>:<>
    <form class="eliza-form" onSubmit={event=>{event.preventDefault();send(draft);}}>
     <label class="eliza-sr" for="eliza-input">Your message</label>
     <input id="eliza-input" ref={input} lang="en" dir="ltr" autocomplete="off" maxLength={200} placeholder="Type to ELIZA…" value={draft} onInput={event=>setDraft((event.target as HTMLInputElement).value)}/>
     <button type="submit" class="game-btn is-primary" disabled={!draft.trim()}>Send</button>
    </form>
    <div class="eliza-suggest" role="group" aria-label="Try saying"><span>Try</span>{suggestions.map(text=><button type="button" class="game-btn" lang="en" dir="ltr" translate={false} onClick={()=>send(text)}>{text}</button>)}</div>
   </>}
   </div>
  </div>
  <p class="toy-note">A re-creation of ELIZA’s 1966 method, with rules written for this page in the style of the original script.</p>
  <section class="eliza-ff" aria-labelledby="eliza-ff-title">
   <h2 id="eliza-ff-title">Fast-forward 60 years</h2>
   <p>Pick a message. ELIZA answers it live; next to it is how a model from 2026 might reply.</p>
   <div class="eliza-presets" role="group" aria-label="Messages">
    {presets.map((item,i)=><button type="button" lang="en" dir="ltr" translate={false} aria-pressed={i===preset} onClick={()=>setPreset(i)}>{item.message}</button>)}
   </div>
   <div class="eliza-compare">
    <figure class="eliza-card is-1966"><figcaption><b>ELIZA, 1966</b><span>Live reply from this page</span></figcaption><p lang="en" dir="ltr" translate={false}>{live.text}</p><p class="eliza-how">{how(live)}</p></figure>
    <figure class="eliza-card is-2026"><figcaption><b>A 2026 model</b><span>Written by Claude for this page in November 2026</span></figcaption><p lang="en" dir="ltr" translate={false}>{presets[preset]!.modern}</p></figure>
   </div>
  </section>
 </div>;
}
