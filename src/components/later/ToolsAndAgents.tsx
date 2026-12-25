import '../../i18n/preact';
import '../../styles/games/tools-and-agents.css';
import {useLayoutEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import PaperBars from '../PaperBars';
import {reducedMotion,usePlayed} from './played';
import {actOnly,actOnlyUsd,agentDetail,agentStars,correctUsd,MAX_STEPS,moves,shuffled,start,type Entry,type Move} from './agent-sim';

// The first bill is fixed so the server and the first client render agree; Play again picks 2, 3 or 4 sets at random.
const FIRST_SETS=3,randomSets=()=>2+Math.floor(Math.random()*3);
function Trace({entries,label}:{entries:Entry[];label:string}){
 return <ol class="agent-trace" aria-label={label}>{entries.map((entry,i)=><li key={i}>
  {entry.thought&&<p class="agent-thought"><span class="agent-label">Thought</span> <span>{entry.thought}</span></p>}
  <p><span class="agent-label">Action</span> <code dir="ltr">{entry.action}</code></p>
  <p class={entry.seen.startsWith('Not accepted')?'agent-seen is-no':'agent-seen'}><span class="agent-label">Result</span> <span>{entry.seen}</span></p>
 </li>)}</ol>;
}
const Earlier=({entries,label}:{entries:Entry[];label:string})=><details class="agent-earlier"><summary>{entries.length===1?'Show 1 earlier step':`Show ${entries.length} earlier steps`}</summary><Trace entries={entries} label={label}/></details>;
export default function ToolsAndAgents(){
 const touch=usePlayed('tools-and-agents');
 const [state,setState]=useState(()=>start(FIRST_SETS));const [trace,setTrace]=useState<Entry[]>([]);
 const [solved,setSolved]=useState(false);const choices=useRef<HTMLDivElement>(null);
 const steps=trace.length,over=solved||steps>=MAX_STEPS,sets=state.sets,rival=actOnly(sets),right=correctUsd(sets).toFixed(2),bare=actOnlyUsd(sets).toFixed(2);
 useLayoutEffect(()=>{if(steps&&!over)choices.current?.scrollIntoView({block:'nearest',behavior:reducedMotion()?'auto':'smooth'});},[steps,over]);
 const take=(move:Move)=>{if(over)return;touch();setTrace([...trace,{thought:move.thought,action:move.action,seen:move.seen}]);setState(move.next);if(move.done)setSolved(true);};
 const replay=()=>{setState(start(randomSets()));setTrace([]);setSolved(false);};
 const result:GameResult={slug:'tools-and-agents',stars:agentStars(steps,solved),score:{value:steps,max:MAX_STEPS,label:'Steps'},
  headline:solved?`I got the bill right in ${steps} steps: $${right}.`:`Ten steps, and still no accepted answer.`,
  detail:over?agentDetail(trace,solved):'',
  idea:'What the paper changed: a model could write a thought, use a tool, read the result and think again. The thoughts keep track of what is still missing.',
  shareText:solved?`I did an AI agent’s thinking for it and got the bill right in ${steps} steps. The run without thoughts got it wrong.`:'I did an AI agent’s thinking for it and ran out of steps. Can you get the bill right?'};
 return <div class="later-game agent-game">
  <GoalBar goal="Do the agent’s thinking. Get the bill accepted in as few steps as you can." status={solved?'Accepted':over?'Out of steps':MAX_STEPS-steps===1?`${MAX_STEPS-steps} step left`:`${MAX_STEPS-steps} steps left`} score={{value:steps,max:MAX_STEPS,label:'Steps'}}/>
  <div class="agent-receipt"><span class="agent-label">Task</span> <p>{`Dinner at Sushi Kanda, Ginza, Tokyo: ${sets} set dinners. What is the bill in US dollars?`}</p></div>
  <div class="agent-lanes">
   <section aria-labelledby="agent-you"><h3 id="agent-you">Thinks, then acts: you</h3>
    {steps===0&&<p class="agent-small agent-first">An agent is a language model that can use tools. This one has a search, a calculator and a waiter who checks its answer.</p>}
    {/* Only the latest step stays above the choices, so they keep their place as the run grows. */}
    {steps>0&&<div class={over?undefined:'agent-latest'} aria-live="polite"><Trace entries={over?trace:trace.slice(-1)} label={over?'Your run':'Your latest step'}/></div>}
    {!over&&<div class="agent-next" ref={choices}><p id="agent-ask">What should it think next?</p>
     <div role="group" aria-labelledby="agent-ask">{shuffled(moves(state),steps,sets).map(move=><button type="button" key={move.id} data-item={steps} onClick={()=>take(move)}>{move.thought}</button>)}</div></div>}
    {!over&&steps>1&&<Earlier entries={trace.slice(0,-1)} label="Your earlier steps"/>}
   </section>
   <section class="agent-rival" aria-labelledby="agent-act"><h3 id="agent-act">Only acts: no thoughts</h3>
    {steps===0?<p class="agent-small">It takes one step each time you do.</p>:over?<><Trace entries={rival} label="The run without thoughts"/><p class="agent-small agent-lesson">{`It answered $${bare}. It saw the service charge and never wrote down that it mattered.`}</p></>
     :<><Trace entries={rival.slice(0,steps).slice(-1)} label="Its latest step"/>{steps>1&&<Earlier entries={rival.slice(0,Math.min(steps,rival.length)-1)} label="Its earlier steps"/>}</>}
   </section>
  </div>
  {over&&<>
   <PaperBars title="Tasks finished, with and without thoughts (%)" rows={[{label:'Household tasks: thoughts and actions',value:71,text:'71',strong:true},{label:'Household tasks: actions only',value:45,text:'45'},{label:'Web shopping: thoughts and actions',value:40,strong:true},{label:'Web shopping: actions only',value:30.1}]} note="From Tables 3 and 4 of the 2022 paper. Its name for thinking between actions is ReAct, from reasoning and acting. The household numbers are the best of six prompts for each method."/>
   <ResultCard result={result} onReplay={replay}/>
  </>}
  <p class="toy-note">The restaurant and its prices are invented. We wrote the run without thoughts to show a mistake the paper describes.</p>
 </div>;
}
