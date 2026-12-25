// "Break the counter": unseen drinks get probability zero (infinite surprise) until some probability is reserved for them.
export const drinks=['tea','coffee','cocoa','juice','water','milk'] as const;
export type Drink=typeof drinks[number];
export const counts:Record<Drink,number>={tea:6,coffee:3,cocoa:1,juice:0,water:0,milk:0};
export const seenTotal=10;
export const unseen=drinks.filter(d=>counts[d]===0);
export const ORDER_SIZE=3,CRASHES_NEEDED=3;
// The ten orders behind the counts, in the order they were served.
export const pastOrders:Drink[]=['tea','coffee','tea','tea','cocoa','coffee','tea','tea','coffee','tea'];
// Seen drinks keep (1 − r) of their observed share; unseen drinks split r equally.
export function drinkProbability(drink:Drink,reserve:number):number {
 return counts[drink]?(1-reserve)*counts[drink]/seenTotal:reserve/unseen.length;
}
export function cupBits(drink:Drink,reserve:number):number {const p=drinkProbability(drink,reserve);return p>0?-Math.log2(p):Infinity;}
export function orderBits(order:readonly Drink[],reserve:number):number {return order.reduce((sum,d)=>sum+cupBits(d,reserve),0);}
export const crashes=(order:readonly Drink[])=>orderBits(order,0)===Infinity;
// Drinks are scored independently, so the same drinks in another order are the same order.
export const orderKey=(order:readonly Drink[])=>[...order].sort().join('+');
// Good's clue, by covering: take one order away and ask whether the others would have known that drink.
export const newWhenCovered=(index:number)=>pastOrders.filter((d,i)=>i!==index&&d===pastOrders[index]).length===0;
/** Good–Turing: the share of the sample that was seen exactly once, n₁/N. */
export const goodEstimate=drinks.filter(d=>counts[d]===1).length/seenTotal;
// The test evening is a fixed list written by hand: twenty cups, two of them new, the rate Good's estimate predicts.
export const evening:Drink[]=['tea','tea','coffee','tea','coffee','juice','tea','cocoa','tea','tea','coffee','tea','tea','milk','coffee','tea','cocoa','tea','coffee','tea'];
export const eveningBits=(reserve:number)=>orderBits(evening,reserve);
export const unseenCups=(order:readonly Drink[])=>order.filter(d=>counts[d]===0).length;
export const bestReserve=unseenCups(evening)/evening.length;
export const MAX_RESERVE=.5;
export function zeroStars(reserve:number):0|1|2|3 {
 if(reserve<=0)return 0;
 const off=Math.round(Math.abs(reserve-bestReserve)*100);
 return off<=3?3:off<=7?2:1;
}
