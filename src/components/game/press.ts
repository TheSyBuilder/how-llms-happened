/*
 Two rules about presses that hold in every game. GoalBar loads this file, so a game has nothing to add.

 A double-click acts once. When the first click brings up a new control, moves one under the pointer or gives a button
 a new meaning, the second one must not press it unseen. So the second of two quick clicks counts only on a control
 that was already there at the first, with the same words on it. A toggle is the same control in both states. A button
 that keeps its words while it moves on to another item, such as "Skip this pair", says which one in data-item. The
 browser counts the run (event.detail): later clicks in it, and keyboard and screen reader clicks, always pass.

 The keyboard keeps its place. When a key that worked a control removes or disables the focused one, the focus goes to
 the nearest main button or other control, looking after the old one first, or else to the goal. A game that moves the
 focus itself wins. The page follows the focus only if the player has not scrolled since that key.
*/
const controls='button,a,input,select,textarea,summary';
const wordsOn=(control:HTMLElement)=>control.textContent+(control.dataset.item??'');
const inGame=(node:Element|null)=>node?.closest('astro-island')?.querySelector('.goal-bar');
// Every control on the page at the first click of a run, if that click was on a control in a game.
let seen:Map<Element,{words:string;box:DOMRect}>|undefined,first:Element|null=null,held:Element[]=[],keys=false,still=false;

const press=(event:MouseEvent)=>{
 const control=(event.target as Element).closest<HTMLElement>(controls),{detail,clientX:x,clientY:y}=event;
 if(detail===2&&control&&seen){
  const was=seen.get(control),box=was?.box;
  const there=control===first||(box&&x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom);
  if(!was||!there||(was.words!==wordsOn(control)&&!control.matches('[aria-pressed],[aria-checked]'))){event.preventDefault();event.stopImmediatePropagation();}
 }
 if(event.type!=='click')return;
 first=control;
 seen=detail===1&&inGame(control)?new Map([...document.querySelectorAll<HTMLElement>(controls)].map(each=>[each,{words:wordsOn(each),box:each.getBoundingClientRect()}])):undefined;
};
// The focused control and everything around it, kept because a removed control no longer knows where it was.
const hold=()=>{
 let node=document.activeElement;
 if(node===document.body)return;
 for(held=[];node;node=node.parentElement)held.push(node);
};
const key=(event:KeyboardEvent)=>{
 hold();
 if(event.metaKey||event.ctrlKey||event.altKey)return;
 const target=event.target as Element,own=inGame(target)||target===document.body;
 const works=target.matches(/^(Enter| )$/.test(event.key)?controls:/^Arrow/.test(event.key)?'input,select':'_');
 // Asked once the game has seen the key: one it handles, such as a shortcut, has its default prevented.
 setTimeout(()=>{still=!!own&&(works||event.defaultPrevented);keys||=still;});
};
if(typeof document!=='undefined'){
 // The mouse button going down already moves a slider and the focus.
 document.addEventListener('mousedown',press,true);
 document.addEventListener('click',press,true);
 document.addEventListener('focusin',hold);
 document.addEventListener('keydown',key,true);
 document.addEventListener('wheel',()=>{still=false;},{passive:true});
 // A pointer that lets go of the focus means to. On the scroll bar it only scrolls.
 document.addEventListener('pointerdown',event=>{still=false;if(event.target!==document.documentElement){keys=false;held=[];}},true);
}

const shown=(control:Element)=>control.getClientRects().length>0;
function placeFocus(root:Element):void {
 const old=held[0],now=document.activeElement;
 if(!keys||!old||!held.includes(root)||(now!==document.body&&now!==old)||root.querySelector('.result-card'))return;
 const here=old.isConnected;
 let next:HTMLElement|undefined;
 // Moving a control in the page also takes the focus off it.
 if(here&&!old.matches(':disabled')&&shown(old)){if(now===old)return;next=old as HTMLElement;}
 else for(const place of held){
  if(!place.isConnected)continue;
  const open=[...place.querySelectorAll<HTMLElement>('button:enabled,input:enabled')].filter(shown);
  next=open.find(control=>control.matches('.is-primary'))??(here?open.find(control=>old.compareDocumentPosition(control)&4):undefined)??(here&&place===root?undefined:open[0]);
  if(next||place===root)break;
 }
 next??=root.querySelector<HTMLElement>('.goal-text')!;
 next.focus({preventScroll:true});if(still)next.scrollIntoView({block:'nearest'});
}
/** Watches one game for as long as its goal bar is on the page. Returns the way to stop. */
export function keepFocus(root:Element):()=>void {
 // After the next paint: by then the browser has let go of a disabled control, and the game has moved the focus if it does so itself.
 const watch=new MutationObserver(()=>{requestAnimationFrame(()=>setTimeout(()=>placeFocus(root)));});
 watch.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']});
 return ()=>watch.disconnect();
}
