// "Can you be random?": a Markov-style counter predicts each A/B press from the two presses before it.
export type Press='A'|'B';
export const ROUNDS=30;
export const contexts=['AA','AB','BA','BB'] as const;
export type Tally=Record<string,[number,number]>;
// Count what followed every pair of presses so far, like Markov counting what followed vowels.
export function tallyPairs(history:readonly Press[]):Tally {
 const tally:Tally={AA:[0,0],AB:[0,0],BA:[0,0],BB:[0,0]};
 for(let i=2;i<history.length;i++)tally[history[i-2]!+history[i-1]!]![history[i]==='A'?0:1]++;
 return tally;
}
function countAfter(history:readonly Press[],size:number){
 const counts:[number,number]=[0,0],context=history.slice(history.length-size).join('');
 for(let i=size;i<history.length;i++)if(history.slice(i-size,i).join('')===context)counts[history[i]==='A'?0:1]++;
 return counts;
}
// The guess is committed before the press. Ties back off to a shorter context: last two, last one, all presses.
export function predictNext(history:readonly Press[]):{guess:Press;context:string;counts:[number,number]} {
 for(const size of [2,1,0]){
  if(history.length<size)continue;
  const counts=countAfter(history,size);
  if(counts[0]!==counts[1])return {guess:counts[0]>counts[1]?'A':'B',context:history.slice(history.length-size).join(''),counts};
 }
 return {guess:'A',context:'',counts:[0,0]};
}
// Replays a finished sequence and scores every committed guess.
export function scoreRun(history:readonly Press[]):{hits:number;total:number;rate:number;marks:boolean[]} {
 const marks=history.map((press,i)=>predictNext(history.slice(0,i)).guess===press);
 const hits=marks.filter(Boolean).length;
 return {hits,total:history.length,rate:history.length?hits/history.length:0,marks};
}
/** A run with an easy pattern, for a player whose own run had none the counter could use. */
export const patternRun:Press[]=Array.from({length:ROUNDS},(_,i)=>i%3===2?'B':'A');
// A counter that cannot see a fair coin's next flip is right half the time, so the coin's score is a binomial(30, ½).
// 10 to 20 holds 95.7% of coin runs; 21 or more turns up in 2.1% of them.
export const COIN_LOW=10,COIN_HIGH=20;
export function coinChance(from:number,to:number,n=ROUNDS):number {
 let ways=1,sum=0;
 for(let k=0;k<=n;k++){if(k>=from&&k<=to)sum+=ways;ways=ways*(n-k)/(k+1);}
 return sum/2**n;
}
export type Reading='read'|'chance'|'dodged';
export const readingOf=(hits:number):Reading=>hits>COIN_HIGH?'read':hits<COIN_LOW?'dodged':'chance';
export function letterStars(hits:number):0|1|2|3 {return hits<=COIN_HIGH?3:hits<=22?2:hits<=25?1:0;}
// Layouts that type another script (Arabic ش) report the physical letter in e.code. Latin layouts keep e.key.
export function shortcutLetter(key:string,code=''):string {
 return /^[^\x00-\x7f]+$/u.test(key)&&/^Key[A-Z]$/.test(code)?code.charAt(3).toLowerCase():key.toLowerCase();
}
export function keyPress(key:string,code=''):Press|undefined {
 const k=shortcutLetter(key,code);
 return k==='a'||k==='arrowleft'?'A':k==='b'||k==='arrowright'?'B':undefined;
}
