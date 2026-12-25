/*
 Keeps the player's place when a game moves to its next part (a new round, question or stage).

  const root = useRef<HTMLDivElement>(null);
  usePart(root, round);                                    // any value that changes exactly when a new part starts
  return <div ref={root}><GoalBar goal={…} />…</div>;      // the root holds this game's GoalBar

 When `part` changes, the goal bar scrolls to the top of the screen if any of it is out of view, and the new goal
 takes the focus, so a screen reader reads it and Tab goes on from there.
 It does nothing on the first load, nothing while `part` stays the same, and nothing once a ResultCard is on the
 page, because the card brings itself into view. Going from the result back to the first part counts as a change.
 A text field keeps the focus, and so does anything outside the game.

 Pass one plain value. For two pieces of state use a string: usePart(root, `${act}-${round}`). Do not include
 anything that changes during a part, such as an answer or a slider.
 A game that puts the focus somewhere better can still do so: call usePart first, then focus with
 {preventScroll:true} in a later effect or a requestAnimationFrame. Remove scrollIntoView calls that did this job.
*/
import type {RefObject} from 'preact';
import {useLayoutEffect,useRef} from 'preact/hooks';

const textField='textarea,select,[contenteditable]:not([contenteditable="false"]),input:not([type="range"],[type="checkbox"],[type="radio"],[type="button"])';
export function showPart(root:Element):void {
 const bar=root.querySelector<HTMLElement>('.goal-bar');
 if(!bar||root.querySelector('.result-card'))return;
 const page=root.ownerDocument,view=page.defaultView!,held=page.activeElement;
 if(!held||held===page.body||(root.contains(held)&&!held.matches(textField)))bar.querySelector<HTMLElement>('.goal-text')?.focus({preventScroll:true});
 const {top,bottom}=bar.getBoundingClientRect();
 if(top>=0&&bottom<=view.innerHeight)return;
 bar.scrollIntoView({block:'start',behavior:view.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
export function usePart(root:RefObject<Element>,part:string|number|boolean):void {
 const shown=useRef(part);
 // A layout effect runs once the new part is in the page and before it is painted.
 useLayoutEffect(()=>{
  if(shown.current===part)return;
  shown.current=part;
  if(root.current)showPart(root.current);
 },[part]);
}
