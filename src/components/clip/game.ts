// Rounds and scoring for the CLIP game, kept apart from the drawing so tests can check them.
import {drawPicture,isHeld,labels,makeRand,pickHeld,rank,shuffle,trainingCombos,type Combo,type Held,type Property,type Rand,type Trainer} from './engine';
export const PAIRS=5,LEARNED=.9,FLIPS=12,FEW_FLIPS=8,MAX_SCORE=12;
/** Everything that is fixed before training starts, from one seed. */
export function makeGame(seed:number){
 const rand=makeRand(seed*7919),held=pickHeld(rand),pairs=pickPairs(held,rand);
 return {seed,held,pairs,pictures:pairs.map(c=>drawPicture(c,rand)),order:mixedOrder(rand),rand};
}
/** Five training pairs with look-alikes: one combination in both sizes, its shape in another pattern, its pattern in another shape. */
export function pickPairs(held:Held,rand:Rand):Combo[]{
 const all=shuffle(trainingCombos(held),rand),first=all.find(c=>c.size===0)!;
 const other=(test:(c:Combo)=>boolean)=>all.find(test)!;
 const picked=[first,{...first,size:1},other(c=>c.shape===first.shape&&c.fill!==first.fill),other(c=>c.fill===first.fill&&c.shape!==first.shape)];
 picked.push(other(c=>c.shape!==first.shape&&c.fill!==first.fill));
 return shuffle(picked,rand);
}
/** A caption order in which no caption already sits on the diagonal. */
function mixedOrder(rand:Rand):number[]{for(;;){const o=shuffle([0,1,2,3,4],rand);if(o.every((v,i)=>v!==i))return o;}}
/** Round 1: one point per true pair marked, one off for every cell marked that the loss pushes apart. */
export const scoreMarks=(marks:ReadonlySet<string>)=>{let points=0;for(const m of marks){const [p,c]=m.split(':');points+=p===c?1:-1;}return Math.max(0,points);};
/** Round 2: whichever property crossed 90% last, or never did. Ties count for both. */
export function learnedLast(crossed:Partial<Record<Property,number>>):Property[]{
 const at=(p:Property)=>crossed[p]??Infinity,all:Property[]=['fill','size','shape'],latest=Math.max(...all.map(at));
 return all.filter(p=>at(p)===latest);
}
/** Round 3: a combination counts as named when more than half of its pictures get its own caption. */
export const named=(right:number,trials:number)=>right*2>trials;
export const foolPoints=(flips:number|null)=>flips===null||flips>FLIPS?0:flips<=FEW_FLIPS?2:1;
export const clipStars=(score:number):0|1|2|3=>score>=11?3:score>=9?2:score>=6?1:0;
/**
 * The picture to fool it with: from 48 fresh ones it names right, the least sure that is still at least 97% sure, so a
 * few well-placed pixels can turn it. Failing that, the surest of the rest. Held-back combinations go first.
 */
const SURE=.97;
export function pickTarget(t:Trainer,held:Held,rand:Rand):{x:Float32Array;text:string}{
 let spare:{x:Float32Array;text:string;sure:number}|undefined;
 for(const pool of [labels.filter(l=>isHeld(held,l)),labels]){
  let best:typeof spare;
  for(let k=0;k<48;k++){
   const l=pool[k%pool.length]!,x=drawPicture({...l,size:1},rand),top=rank(t,x)[0]!,sure=top.share;
   if(top.text!==l.text)continue;
   if(sure>=SURE){if(!best||sure<best.sure)best={x,text:l.text,sure};}
   else if(!spare||sure>spare.sure)spare={x,text:l.text,sure};
  }
  if(best)return best;
 }
 if(spare)return spare;
 const x=drawPicture({...labels[0]!,size:1},rand);return {x,text:rank(t,x)[0]!.text};
}
