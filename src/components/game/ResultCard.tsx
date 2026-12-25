import '../../i18n/preact';
import '../../styles/game.css';
import {useEffect,useLayoutEffect,useRef,useState} from 'preact/hooks';
import {t} from '../../i18n/core';
import {eras,metaFor,nextChapter} from '../../lib/chapter-meta';
import {markCompleted,markPlayed} from '../../lib/progress';
import {chapterUrl,drawResultImage,resultKey,saveResultImage,scoreText,xIntentUrl} from '../../lib/share';
import {isolateNames,isolateRuns} from './bidi';
// `detail` says how this player did; `idea` says what the paper changed and is the same for everyone.
export type GameResult={slug:string;progressSlug?:string;completed?:boolean;headline:string;detail?:string;idea?:string;score?:{value:number;max?:number;label:string};stars?:0|1|2|3;shareText:string};
const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
async function copy(text:string){
 try{await navigator.clipboard.writeText(text);return true;}catch{return false;}
}
// Why to go on: the problem this chapter left open and where to go for it. When the next chapter is about something
// else, the page names the chapter that takes the problem up; otherwise a later chapter that used this one's ideas.
// While the card shows the problem, chapter.css hides the same words in the closing block.
// Read from the closing block of the chapter page, which already holds both in the reader's language, so the
// lineage data never ships to the browser. Elsewhere (the home page challenge) there is no such block.
function handoff(slug:string,nextSlug?:string){
 const end=typeof document==='undefined'?null:document.querySelector<HTMLElement>(`.chapter-page[data-chapter="${slug}"] .chapter-end`);
 const words=(selector:string,root:Element|null|undefined=end)=>root?.querySelector(selector)?.textContent?.trim()??'';
 const link=[...end?.querySelectorAll<HTMLAnchorElement>('.chapter-children a')??[]].find(a=>!a.pathname.endsWith(`/chapters/${nextSlug}/`));
 return {answer:end?.dataset.answer,label:words('.lineage-kind'),leaves:words('.chapter-end-leaves'),
  branch:link&&{href:link.getAttribute('href')!,label:words('.lineage-kind',link.closest('.chapter-children')),year:words('bdi',link),title:words('span',link)}};
}
// `next` replaces the link to the following chapter, for a game that is not played inside its own chapter.
export default function ResultCard({result,onReplay,next:override}:{result:GameResult;onReplay:()=>void;next?:{href:string;label:string}}){
 const heading=useRef<HTMLHeadingElement>(null);const [status,setStatus]=useState('');const [burst,setBurst]=useState(false);
 const meta=metaFor(result.slug),following=nextChapter(result.slug),era=meta&&eras.find(item=>item.id===meta.era);
 const url=chapterUrl(result.slug),key=resultKey(result);
 const next=override??(following&&{href:`/chapters/${following.slug}/#play`,label:`Next: ${following.year} · ${following.title}`});
 const {answer,label,leaves,branch}=handoff(result.slug,following?.slug);
 const taken=answer?metaFor(answer):undefined;
 // A layout effect runs in the same task as the DOM commit, so a visible card is always a saved result.
 useLayoutEffect(()=>{
  const slug=result.progressSlug??result.slug;
  if(result.completed===false)markPlayed(slug);
  else markCompleted(slug,{best:result.headline,...(result.stars===undefined?{}:{stars:result.stars})});
 },[key,result.progressSlug,result.completed]);
 useEffect(()=>{
  const target=heading.current;target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest',behavior:reduced()?'auto':'smooth'});setStatus('');
  if((result.stars??0)>=1&&!reduced()){setBurst(true);navigator.vibrate?.(10);const timer=setTimeout(()=>setBurst(false),700);return ()=>clearTimeout(timer);}
  return undefined;
 },[key]);
 const save=async()=>{
  setStatus('Saving image…');
  try{
   const canvas=await drawResultImage(document.createElement('canvas'),{url,headline:result.headline,...(meta?{title:meta.title,year:meta.year,era:meta.era}:{}),...(result.score?{score:result.score}:{}),...(result.stars===undefined?{}:{stars:result.stars})});
   const outcome=await saveResultImage(canvas,`llm-lineage-${result.slug}.png`);
   setStatus(outcome==='downloaded'?'Image saved.':outcome==='shared'?'Image shared.':'');
  }catch{setStatus('Could not make the image.');}
 };
 return <section class="result-card" aria-labelledby={`result-${result.slug}`}>
  {burst&&<span class="result-burst" aria-hidden="true">{Array.from({length:8},(_,i)=><i style={`--i:${i}`}/>)}</span>}
  <div class="result-top">
   {meta&&era&&<span class="era-badge" style={`--era:var(--era-${meta.era})`}>{`Era: ${era.label}`}</span>}
   {result.stars!==undefined&&<span class="result-stars" role="img" aria-label={`${result.stars} of 3 stars`}>{'★'.repeat(result.stars)+'☆'.repeat(3-result.stars)}</span>}
  </div>
  <h2 id={`result-${result.slug}`} class="result-headline" tabIndex={-1} ref={heading}>{isolateRuns(result.headline)}</h2>
  {result.detail&&<p class="result-detail">{isolateRuns(result.detail)}</p>}
  {result.idea&&<p class="result-idea">{isolateRuns(result.idea)}</p>}
  {result.score&&<p class="result-score"><span>{result.score.label}</span> <strong><bdi dir="ltr">{scoreText(result.score)}</bdi></strong></p>}
  <div class="result-actions">
   <a class="game-btn is-primary" href={xIntentUrl(t(result.shareText),url)} target="_blank" rel="noopener noreferrer">Share on X</a>
   <button type="button" class="game-btn" onClick={async()=>setStatus(await copy(url)?'Link copied.':'Could not copy the link.')}>Copy link</button>
   <button type="button" class="game-btn" onClick={save}>Save image</button>
   <button type="button" class="game-btn" onClick={onReplay}>Play again</button>
  </div>
  <p class="result-status" role="status">{status}</p>
  {leaves&&<div class="result-leaves"><p class="result-leaves-label">{isolateNames(label)}</p><p>{isolateNames(leaves)}</p></div>}
  {taken&&<a class="result-next is-answer" href={`/chapters/${taken.slug}/#play`}><span>{isolateNames(`Takes this up: ${taken.year} · ${taken.title}`)}</span> <span class="dir-arrow" aria-hidden="true">→</span></a>}
  {next&&<a class="result-next" href={next.href}><span>{isolateNames(next.label)}</span> <span class="dir-arrow" aria-hidden="true">→</span></a>}
  {branch&&!taken&&<a class="result-branch" href={branch.href}><span>{isolateNames(branch.label)}</span> <bdi dir="ltr">{branch.year}</bdi> <span>{isolateNames(branch.title)}</span></a>}
 </section>;
}
