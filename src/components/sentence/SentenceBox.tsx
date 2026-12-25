import '../../i18n/preact';
import '../../styles/games/sentence.css';
import type {ComponentChildren} from 'preact';
import {useEffect,useRef,useState} from 'preact/hooks';
import {DEFAULT_SENTENCE,EXAMPLES,forgetSentence,getSentence,MAX_CHARS,MAX_WORDS,saveSentence,sentenceWords,type MySentence} from '../../lib/my-sentence';

/** The visitor's sentence. The server and the first render use the default; storage is read after hydration. */
export function useSentence(){
 const [sentence,setSentence]=useState<MySentence>({text:DEFAULT_SENTENCE,mine:false});
 useEffect(()=>setSentence(getSentence()),[]);
 return [sentence,setSentence] as const;
}
type Props={sentence:MySentence;onChange:(sentence:MySentence)=>void;id:string;collapsed?:boolean;saved?:string;children?:ComponentChildren};
export default function SentenceBox({sentence,onChange,id,collapsed=false,saved='Saved in this browser.',children}:Props){
 const [open,setOpen]=useState(!collapsed),[draft,setDraft]=useState(''),[note,setNote]=useState('');
 const field=useRef<HTMLInputElement>(null),change=useRef<HTMLButtonElement>(null);
 useEffect(()=>{setDraft(sentence.mine?sentence.text:'');},[sentence]);
 const count=sentenceWords(draft).length,long=count>MAX_WORDS;
 const close=()=>{if(collapsed){setOpen(false);requestAnimationFrame(()=>change.current?.focus());}};
 const use=(raw:string)=>{
  const result=saveSentence(raw);
  if(!result){setNote('Type at least one word.');return;}
  setNote(result.kept?saved:'Your browser blocks saving, so this sentence lasts until you leave the page.');
  onChange({text:result.text,mine:true});close();
 };
 return <div class={`sent-box${collapsed?' is-compact':''}`}>
  {collapsed&&<div class="sent-line">
   <p><span class="sent-label">{sentence.mine?'Your sentence':'Example sentence'}</span> <q lang="en" dir="auto" translate={false}>{sentence.text}</q></p>
   <button type="button" class="game-btn" ref={change} aria-expanded={open} aria-controls={`${id}-form`} onClick={()=>{setOpen(!open);if(!open)requestAnimationFrame(()=>field.current?.focus());}}>{open?'Close':sentence.mine?'Change it':'Write your own'}</button>
  </div>}
  {open&&<form id={`${id}-form`} class="sent-form" onSubmit={event=>{event.preventDefault();if(!long)use(draft);}}>
   <label class="sent-label" for={`${id}-input`}>{`Your sentence, up to ${MAX_WORDS} words, in English`}</label>
   <div class="sent-entry">
    <input id={`${id}-input`} ref={field} type="text" lang="en" dir="auto" autocomplete="off" maxLength={MAX_CHARS} placeholder={DEFAULT_SENTENCE} value={draft} onInput={event=>{setDraft(event.currentTarget.value);setNote('');}}/>
    <button type="submit" class="game-btn is-primary" disabled={!count||long}>Use it</button>
   </div>
   <div class="sent-examples" role="group" aria-label="Example sentences">{EXAMPLES.map(text=><button type="button" class="sent-example" lang="en" dir="ltr" translate={false} onClick={()=>use(text)}>{text}</button>)}</div>
   <p class="sent-private">It stays in this browser. Nothing you type here is sent anywhere.{sentence.mine&&<> <button type="button" class="sent-forget" onClick={()=>{forgetSentence();setNote('Forgotten.');onChange(getSentence());close();}}>Forget my sentence</button></>}</p>
  </form>}
  <p class="sent-status" role="status">{long?`${count} words. Keep it to ${MAX_WORDS}.`:note}</p>
  {children}
 </div>;
}
