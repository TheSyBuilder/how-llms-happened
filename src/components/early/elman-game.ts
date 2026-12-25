// "How long does a clue last?": one recurrent hidden number, h = tanh(w·copy + x). The copy of the last state is always
// exact; w is how strongly the network listens to it.
export const LEAN=.6,SHOWN=2,CLUE=1;
// Small hand-picked inputs. They carry no clue, but they are not zero, so they jostle the state.
export const fillers=[['where',.1],['some',.1],['old',.1],['men',-.1],['fished',-.1],['ran',-.05],['past',.05],['farms',-.05],['and',.05],['mills',-.1],['on',-.05],['down',.05]] as const;
export const laterFillers=[['that',-.05],['she',.05],['had',-.05],['saved',.05]] as const;
export const listening=[.7,.9,1.5] as const;
export const nextState=(state:number,weight:number,input:number)=>Math.tanh(weight*state+input);
/** The state after the clue, then after each following input. The memory is empty before the clue. */
export function clueTrace(weight:number,inputs:readonly number[]=fillers.map(f=>f[1]),clue=CLUE,start=0):number[] {
 const trace=[nextState(start,weight,clue)];
 for(const x of inputs)trace.push(nextState(trace.at(-1)!,weight,x));
 return trace;
}
// Fixed readout: how strongly the reader leans to the clue's meaning ("water" for river, "cash" for money).
export const lean=(state:number)=>1/(1+Math.exp(-4*state));
/** How many fillers in a row the lean stays at 60% or more. */
export function clueLife(trace:readonly number[]):number {
 let k=0;while(k+1<trace.length&&lean(trace[k+1]!)>=LEAN)k++;
 return k;
}
export const NEVER=fillers.length;
/** A bet names the last filler the clue survives, or NEVER. A clue that never fades only pays the exact call. */
export function betPoints(bet:number,actual:number):number {
 if(bet===NEVER||actual===NEVER)return bet===actual?3:0;
 return Math.max(0,3-Math.abs(bet-actual));
}
export function cutPoints(cuts:readonly number[],starts:readonly number[]):{hits:number;wrong:number;points:number} {
 const hits=cuts.filter(c=>starts.includes(c)).length,wrong=cuts.length-hits;
 return {hits,wrong,points:Math.max(0,hits-wrong)};
}
export function elmanStars(points:number,max:number):0|1|2|3 {const r=points/max;return r>=.8?3:r>=.55?2:r>=.3?1:0;}
