// The learning loop of byte pair encoding on the toy vocabulary of Sennrich et al. (2016), section 3.2:
// low x5, lower x2, newest x6, widest x3. The paper also adds an end-of-word mark, left out here.
export type Entry={count:number;pieces:string[]};
export const TOY:readonly Entry[]=[['low',5],['lower',2],['newest',6],['widest',3]].map(([word,count])=>({count:count as number,pieces:[...word as string]}));
export const MERGES=4,NEEDED=3;
export type Pair={left:string;right:string;count:number};
/** Every neighbouring pair, counted once for each time its word appears, in reading order. */
export function countPairs(words:readonly Entry[]):Pair[]{
 const pairs=new Map<string,Pair>();
 for(const {count,pieces} of words)for(let i=0;i<pieces.length-1;i++){
  const key=`${pieces[i]}|${pieces[i+1]}`,pair=pairs.get(key)??{left:pieces[i]!,right:pieces[i+1]!,count:0};
  pair.count+=count;pairs.set(key,pair);
 }
 return [...pairs.values()];
}
export function merge(pieces:readonly string[],{left,right}:Pick<Pair,'left'|'right'>):string[]{
 const out:string[]=[];
 for(let i=0;i<pieces.length;i++){if(pieces[i]===left&&pieces[i+1]===right){out.push(left+right);i++;}else out.push(pieces[i]!);}
 return out;
}
export const mergeAll=(words:readonly Entry[],pair:Pick<Pair,'left'|'right'>):Entry[]=>words.map(word=>({...word,pieces:merge(word.pieces,pair)}));
/** How many pieces the whole text takes. */
export const textLength=(words:readonly Entry[])=>words.reduce((sum,{count,pieces})=>sum+count*pieces.length,0);
export const topCount=(pairs:readonly Pair[])=>Math.max(...pairs.map(pair=>pair.count));
