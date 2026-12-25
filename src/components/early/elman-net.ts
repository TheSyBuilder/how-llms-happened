// Elman's letter experiment (1990, Table 2 and Figure 6), trained in the reader's browser: 5 inputs, 20 hidden units,
// 20 context units holding an exact copy of the last hidden state, 5 outputs, ten passes over the letters of 200
// sentences built from 15 words, with no gaps. Two differences from the paper: the words are made up, so nobody can
// read them off the screen, and they are drawn at random with no grammar. The paper gives no learning rate; 0.3 is ours.
export const lexicon=['bakodi','rulam','tefi','nomusa','pelo','dagitu','sivo','lerumi','kona','famitu','gebo','zalor','mifune','huda','wopira'];
export const PASSES=10,HIDDEN=20,RATE=.3;
// Seed 7 separates word starts from other letters about as well as the middle one of 100 seeds we tried.
export const SEED=7;
// Stretches of seven different words where every word start stands above every other letter after training.
export const stretches=[[2608,35],[1478,36],[3938,34]] as const;
export function seeded(s:number){
 return ()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
}
const squash=(x:number)=>1/(1+Math.exp(-x));
export type LetterReader={text:string;starts:number[];/** One pass over the text. Returns the error on every letter, and learns from it when asked. */pass:(learn:boolean)=>number[]};
export function letterReader(seed=SEED):LetterReader {
 const random=seeded(seed),letters=[...new Set(lexicon.join(''))].sort(),words:string[]=[];
 for(let s=0;s<200;s++){const size=4+Math.floor(random()*6);for(let i=0;i<size;i++)words.push(lexicon[Math.floor(random()*lexicon.length)]!);}
 const text=words.join(''),starts:number[]=[];let at=0;for(const word of words){starts.push(at);at+=word.length;}
 // Each letter is a random row of five bits, no two alike, as in the paper.
 const bits=()=>Array.from({length:5},()=>random()<.5?0:1);letters.forEach(bits);
 const used=new Set<string>(),codes=letters.map(()=>{let code;do code=bits();while(used.has(code.join('')));used.add(code.join(''));return code;});
 const ids=Array.from(text,c=>letters.indexOf(c)),small=()=>random()*.6-.3,grid=(rows:number,cols:number)=>Array.from({length:rows},()=>Array.from({length:cols},small));
 const fromInput=grid(HIDDEN,6),fromCopy=grid(HIDDEN,HIDDEN),toOutput=grid(5,HIDDEN+1);
 return {text,starts,pass(learn){
  let copy:number[]=Array(HIDDEN).fill(.5);const errors=[0];
  for(let t=0;t+1<ids.length;t++){
   const x=codes[ids[t]!]!,want=codes[ids[t+1]!]!;
   const hidden=fromInput.map((row,j)=>{let sum=row[5]!;for(let i=0;i<5;i++)sum+=row[i]!*x[i]!;const back=fromCopy[j]!;for(let i=0;i<HIDDEN;i++)sum+=back[i]!*copy[i]!;return squash(sum);});
   const out=toOutput.map(row=>{let sum=row[HIDDEN]!;for(let i=0;i<HIDDEN;i++)sum+=row[i]!*hidden[i]!;return squash(sum);});
   errors.push(Math.sqrt(out.reduce((sum,y,k)=>sum+(y-want[k]!)**2,0)/5));
   if(learn){
    // The error goes back one step only: the copy is treated as an ordinary input.
    const atOut=out.map((y,k)=>(y-want[k]!)*y*(1-y));
    const atHidden=hidden.map((h,j)=>{let sum=0;for(let k=0;k<5;k++)sum+=atOut[k]!*toOutput[k]![j]!;return sum*h*(1-h);});
    toOutput.forEach((row,k)=>{const d=RATE*atOut[k]!;for(let j=0;j<HIDDEN;j++)row[j]!-=d*hidden[j]!;row[HIDDEN]!-=d;});
    for(let j=0;j<HIDDEN;j++){const d=RATE*atHidden[j]!,row=fromInput[j]!,back=fromCopy[j]!;for(let i=0;i<5;i++)row[i]!-=d*x[i]!;row[5]!-=d;for(let i=0;i<HIDDEN;i++)back[i]!-=d*copy[i]!;}
   }
   copy=hidden;
  }
  return errors;
 }};
}
/** The chance that a randomly picked word start has a bigger error than a randomly picked other letter. */
export function startsStandOut(errors:readonly number[],starts:readonly number[]):number {
 const first=new Set(starts),inside=errors.filter((_,i)=>i>0&&!first.has(i)).sort((a,b)=>a-b),heads=starts.filter(i=>i>0);
 let below=0;
 for(const i of heads){let lo=0,hi=inside.length;while(lo<hi){const mid=(lo+hi)>>1;if(inside[mid]!<errors[i]!)lo=mid+1;else hi=mid;}below+=lo;}
 return below/heads.length/inside.length;
}
