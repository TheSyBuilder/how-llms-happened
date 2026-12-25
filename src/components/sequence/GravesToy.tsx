import '../../i18n/preact';
import '../../styles/games/graves.css';
import {useEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {markPlayed} from '../../lib/progress';
import {bestAttempt,braveFrom,bracketLines,bracketText,chances,checkLine,closingChance,feedBack,finishLine,lineStars,maxChars,minChars,minWords,openLine,order,pickLetter,quote,sampleText,startTemperature,tidy,trainCharModel,triesPerGame,wordsOf,type Attempt,type CharModel} from './letters';

const temp=(t:number)=>t.toFixed(1);
const percent=(p:number)=>p<.01?'<1%':`${Math.round(p*100)}%`;
const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
// Rendering the sentence with a placeholder lets the i18n hook translate it without ever looking up the typed words.
const SLOT='\uE000';
const withWords=(sentence:string,words:string)=><>{String((<span>{sentence}</span>).props.children).split(SLOT).map((part,i)=><>{i>0&&<bdi translate={false}>{words}</bdi>}{part}</>)}</>;
/** A line with the last few characters boxed: all the counter can see. */
function Seen({line}:{line:string}) {
  const chars=Array.from(line),cut=Math.max(0,chars.length-order);
  return <><span translate={false}>{chars.slice(0,cut).join('')}</span><span class="graves-seen" translate={false}>{chars.slice(cut).join('')}</span></>;
}
function Letter({char}:{char:string}) {
  return char===' '?<span>space</span>:char==='\n'?<span>end of line</span>:<bdi translate={false}>{char}</bdi>;
}

type Call='open'|'plain'|'same';
const calls:{id:Call;text:string}[]=[{id:'open',text:'The first, its bracket is still open'},{id:'plain',text:'The second'},{id:'same',text:'Neither, the chance is the same'}];
/** Two lines with the same last four characters, one with a bracket still open. */
function BracketRound({onDone}:{onDone:(right:boolean)=>void}) {
  const [model]=useState(()=>trainCharModel(bracketText));
  const [call,setCall]=useState<Call|null>(null);
  const heading=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[call]);
  const lines=(['open','plain'] as const).map(id=>({id,line:bracketLines[id],chance:closingChance(model,bracketLines[id])}));
  return <div class="graves-bracket">
    <p class="graves-say" tabIndex={-1} ref={heading} aria-live="polite">{call?(call==='same'?'Right. The counter cannot tell these lines apart.':'No. The counter gives both lines the same chance.'):'One more test. A fresh counter has read plenty of brackets. In which line is “)” more likely to come next?'}</p>
    {lines.map(({id,line,chance})=><div class="graves-test" key={id}>
      <p class="graves-line" dir="ltr" lang="en" translate={false}>{call?<Seen line={line}/>:line}<span class="graves-cursor" aria-hidden="true"/></p>
      {call&&<div class="graves-bar"><b dir="ltr">)</b><span><i style={`--p:${chance}`}/></span><output dir="ltr">{percent(chance)}</output></div>}
    </div>)}
    {!call?<div class="game-choices" role="group" aria-label="Where is the closing bracket more likely?">{calls.map(item=><button type="button" key={item.id} onClick={()=>setCall(item.id)}>{item.text}</button>)}</div>:<>
      <div class="graves-reach">
        <div><p>This counter sees four characters</p><svg viewBox="0 0 300 54" aria-hidden="true"><text x="4" y="24">(</text><path class="far" d="M22 19H232"/><rect x="238" y="3" width="50" height="30" rx="6"/><text x="246" y="24">hat</text></svg></div>
        <div><p>Graves’s network carried a memory along</p><svg viewBox="0 0 300 54" aria-hidden="true"><text x="4" y="24">(</text><path class="far" d="M22 19H232"/><text x="246" y="24">hat</text><text x="284" y="24">)</text><path class="held" d="M8 34V44H289V34"/></svg></div>
      </div>
      <p>The paper reports that its network balanced brackets and quotes, and even nested tags. It could do that only by remembering that one was open.</p>
      <div class="graves-actions"><button type="button" class="game-btn is-primary" onClick={()=>onDone(call==='same')}>See my result</button></div>
    </>}
  </div>;
}

export default function GravesToy() {
  const [text,setText]=useState(sampleText);
  const [model,setModel]=useState<CharModel|null>(null);
  const [temperature,setTemperature]=useState(startTemperature);
  const [line,setLine]=useState('');
  const [picks,setPicks]=useState(0);
  const [picked,setPicked]=useState<string|null>(null);
  const [running,setRunning]=useState(false);
  const [ended,setEnded]=useState(false);
  const [attempts,setAttempts]=useState<Attempt[]>([]);
  const [stage,setStage]=useState<'write'|'bracket'|'done'>('write');
  const [bracketRight,setBracketRight]=useState(false);
  const root=useRef<HTMLDivElement>(null),played=useRef(false);
  usePart(root,model?stage:'train');
  const touch=()=>{if(!played.current){played.current=true;markPlayed('graves');}};
  const enough=text.trim().length>=minChars;
  const open=(source:CharModel)=>{setLine(openLine(source,Math.random()));setPicks(0);setPicked(null);setRunning(false);setEnded(false);};
  const train=()=>{touch();const next=trainCharModel(text);setModel(next);setAttempts([]);open(next);};
  const odds=model&&!ended?chances(model,line,temperature):[];
  const close=(finished:string)=>{
    const clean=tidy(finished),check=checkLine(model!,clean);
    setLine(clean);setEnded(true);setRunning(false);setPicked(null);
    setAttempts(list=>[...list,{line:clean,temperature,count:check.count,invented:check.invented,stars:lineStars(check.count,temperature,check.allReal)}]);
  };
  const add=(char:string)=>{const next=feedBack(line,char);setPicks(n=>n+1);setPicked(null);if(next.ended)close(next.line);else setLine(next.line);};
  // One press marks the winning bar, then feeds it back. A running line goes through the same two steps faster.
  useEffect(()=>{
    if(!model||ended||(!running&&picked===null))return undefined;
    if(picked!==null){const timer=setTimeout(()=>add(picked),reduced()?0:running?45:550);return ()=>clearTimeout(timer);}
    const timer=setTimeout(()=>setPicked(pickLetter(odds,Math.random())),45);return ()=>clearTimeout(timer);
  },[model,running,picked,line,ended]);
  // Swapping the buttons can drop keyboard focus to the page. Put it on the new main button.
  const actions=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(played.current&&document.activeElement===document.body)actions.current?.querySelector<HTMLElement>('.is-primary, button')?.focus({preventScroll:true});},[model,running,ended]);
  const pickOne=()=>{touch();setPicked(pickLetter(odds,Math.random()));};
  const skip=()=>{touch();setPicks(n=>n+1);close(finishLine(model!,picked===null?line:feedBack(line,picked).line,temperature,Math.random));};
  const replay=()=>{setAttempts([]);setStage('write');setTemperature(startTemperature);if(model)open(model);};
  const latest=ended?attempts.at(-1):undefined,best=bestAttempt(attempts),winning=best&&best.stars>0,timid=!!best&&!winning&&!best.invented.length&&best.count>=minWords,used=attempts.length>=triesPerGame;
  const top=odds.slice(0,6),rest=odds.slice(6).reduce((sum,[,p])=>sum+p,0),restPicked=picked!==null&&!top.some(([char])=>char===picked);
  const stars=best?(bracketRight?best.stars:Math.min(best.stars,2) as 0|1|2):0;
  const result:GameResult|null=best?{
    slug:'graves',
    headline:winning?`My bot wrote ${best.count} real words at temperature ${temp(best.temperature)}.`:timid?`My bot wrote ${best.count} real words, but only by playing safe.`:'My bot never wrote a full line of real words.',
    detail:bracketRight?`“${quote(best.line,140)}” You saw why it cannot close a bracket: it remembers only four characters.`:`“${quote(best.line,140)}” It remembers only four characters, so it forgets an open bracket.`,
    idea:'Graves’s 2013 network wrote the same way, letter by letter, with a memory long enough to close its brackets.',
    ...(winning?{score:{value:best.count,label:'Real words'}}:{}),
    stars,
    shareText:winning?`My bot, trained on my own text, says: “${quote(best.line)}” (${best.count} real words at temperature ${temp(best.temperature)})`:`My bot, trained on my own text, mumbled: “${quote(best.line)}”`,
  }:null;

  return <div class="graves-game" ref={root}>
    <GoalBar goal={!model?'Train a bot on your text, then get it to write.':`Get a line of ${minWords}+ words, all of them real words from your text, at a temperature of ${temp(braveFrom)} or more.`} status={!model?'Not trained yet':stage==='done'?'Finished':stage==='bracket'?'Last test':`Line ${Math.min(attempts.length+(ended?0:1),triesPerGame)} / ${triesPerGame}`} {...(model&&best?{score:{value:best.stars,max:3,label:'Best stars'}}:{})}/>
    {stage==='done'&&result?<ResultCard result={result} onReplay={replay}/>:stage==='bracket'?<BracketRound onDone={right=>{setBracketRight(right);setStage('done');}}/>:!model?<div class="graves-train">
      <label class="graves-label" for="graves-text">Paste a few of your posts or a paragraph you wrote</label>
      <textarea id="graves-text" dir="auto" translate={false} rows={8} maxLength={maxChars} value={text} onInput={e=>setText(e.currentTarget.value)}/>
      <p class="graves-count"><span dir="ltr">{`${text.length} / ${maxChars}`}</span> characters{enough?'':` · at least ${minChars} needed`}</p>
      <div class="graves-actions">
        <button type="button" class="game-btn is-primary" disabled={!enough} onClick={train}>Train my bot</button>
        <button type="button" class="game-btn" disabled={text===sampleText} onClick={()=>setText(sampleText)}>Use the sample</button>
      </div>
    </div>:<div class="graves-play">
      <div class="graves-heat">
        <p>Temperature sets how much the bot gambles. Low, it picks the likeliest letter. High, unlikely letters get a chance too.</p>
        <label class="graves-label" for="graves-temperature">Temperature <output dir="ltr">{temp(temperature)}</output></label>
        <input id="graves-temperature" class="graves-range" type="range" min=".2" max="2" step=".1" value={temperature} disabled={!ended&&(picks>0||picked!==null||running)} onInput={e=>{touch();setTemperature(Number(e.currentTarget.value));}}/>
        <div class="graves-ends"><span>Safe copying</span><span>Wild guesses</span></div>
        <p class="graves-hint">Set it before a line starts. ★ from 0.8 · ★★ from 1.0 · ★★★ from 1.2 with 8+ words</p>
      </div>
      <div class="graves-paper">
        <p class="graves-line" dir="auto" translate={false}>{latest?latest.line.split(/(\s+)/).map((piece,i)=>{const bad=wordsOf(piece).some(word=>latest.invented.includes(word));return bad?<mark key={i} translate={false}>{piece}</mark>:piece;}):<><Seen line={line}/>{picked!==null&&picked!=='\n'&&<b class="graves-new">{picked===' '?'\u00a0':picked}</b>}<span class="graves-cursor" aria-hidden="true"/></>}</p>
        <p class="graves-verdict" aria-live="polite">{latest?(latest.stars?`${latest.count} real words at ${temp(latest.temperature)}. ${'★'.repeat(latest.stars)}`:latest.invented.length?withWords(`Invented: ${SLOT}`,latest.invented.slice(0,4).join(', ')):latest.count<minWords?latest.count===1?`Only 1 word. It needs ${minWords}.`:`Only ${latest.count} words. It needs ${minWords}.`:`${latest.count} real words, but at ${temp(latest.temperature)} it plays safe and mostly copies your text. Turn it up to ${temp(braveFrom)} or more.`):picks===0?'It starts with a word from your text. The box marks all it can see.':'Each letter it picks becomes part of what it reads next.'}</p>
      </div>
      {!latest&&<div class="graves-odds" role="group" aria-label="Chances for the next character">
        {top.map(([char,p])=><div class={`graves-bar ${picked===char?'is-picked':''}`} key={char}><b><Letter char={char}/></b><span><i style={`--p:${p}`}/></span><output dir="ltr">{percent(p)}</output></div>)}
        {rest>0&&<div class={`graves-bar is-rest ${restPicked?'is-picked':''}`}><b><span>others</span></b><span><i style={`--p:${rest}`}/></span><output dir="ltr">{percent(rest)}</output></div>}
      </div>}
      <div class="graves-actions" ref={actions}>
        {latest?<>
          {!used&&<button type="button" class="game-btn is-primary" onClick={()=>open(model)}>Start another line</button>}
          {(winning||used)&&<button type="button" class={`game-btn ${used?'is-primary':''}`} onClick={()=>setStage('bracket')}>Finish with my best line</button>}
        </>:running?<button type="button" class="game-btn is-primary" onClick={skip}>Skip to the end</button>:<>
          <button type="button" class="game-btn is-primary" aria-disabled={picked!==null} onClick={()=>{if(picked===null)pickOne();}}>Pick a letter</button>
          <button type="button" class="game-btn" aria-disabled={picked!==null} onClick={()=>{if(picked!==null)return;touch();if(reduced())skip();else setRunning(true);}}>Write the rest</button>
        </>}
      </div>
      {attempts.length>1&&<ol class="graves-history" aria-label="Earlier lines">{attempts.slice(0,latest?-1:undefined).reverse().map((attempt,i)=><li key={i}><span dir="ltr">{temp(attempt.temperature)}</span> <span dir="auto" translate={false}>{quote(attempt.line,60)}</span> <b aria-label={attempt.stars===1?'1 star':`${attempt.stars} stars`}>{'★'.repeat(attempt.stars)||'·'}</b></li>)}</ol>}
      <p class="graves-stats">{model.vocab.size===1?`Trained on ${model.chars} characters and only 1 word.`:`Trained on ${model.chars} characters and ${model.vocab.size} different words.`} <button type="button" class="graves-link" onClick={()=>{setModel(null);setAttempts([]);}}>Change text</button></p>
    </div>}
    <p class="toy-note">Your bot is a small letter counter trained in this tab. It writes with the paper’s loop but remembers four characters, where Graves’s network had a long memory. Your text never leaves the page.</p>
  </div>;
}
