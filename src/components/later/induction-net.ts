// A two-layer, attention-only transformer whose weights are set by hand, not trained. Every number the game shows
// comes from `run`: embed, two rounds of softmax attention that add into the residual stream, then unembed.
export type Role='previous'|'same'|'first'|'induction'|'habit'|'vowel';
export type Matrix=number[][];
type Head={role:Role;layer:1|2;q:Matrix;k:Matrix;v:Matrix;o:Matrix};
export const ALPHABET='abcdefghijklmnopqrstuvwxyz';
export const MAX_LETTERS=8;
// Token 0 is the start marker; letters are 1–26.
const TOKENS=27,PLACES=MAX_LETTERS+1;
// The residual stream has four named parts: this token, its place, the note about the token before it, and votes.
const TOK=0,POS=TOKENS,NOTE=POS+PLACES,OUT=NOTE+TOKENS,WIDTH=OUT+TOKENS;
// SHARP makes a matching query and key win the softmax; REST is the weaker pull of the start marker.
const SHARP=8,REST=.5;
// Invented letter habits: likely followers, strongest first.
const habits:Record<string,string>={a:'nts',b:'elo',c:'oha',d:'eio',e:'rsn',f:'oir',g:'ehr',h:'eai',i:'nts',j:'uo',k:'ei',l:'eil',m:'eao',n:'dgt',o:'nru',p:'era',q:'u',r:'eai',s:'teh',t:'heo',u:'rsn',v:'ei',w:'aih',x:'pt',y:'os',z:'eo'};
const HABIT=[3,1.5,.8],COPY=6;
const idOf=(letter:string)=>ALPHABET.indexOf(letter)+1;
const letters=Array.from({length:26},(_,i)=>i+1),tokens=[0,...letters],places=Array.from({length:PLACES},(_,i)=>i);
function weights(rows:number,cols:number,entries:[number,number,number][]):Matrix {
 const m=Array.from({length:rows},()=>new Array<number>(cols).fill(0));
 for(const [r,c,value] of entries)m[r]![c]!+=value;
 return m;
}
export function multiply(a:Matrix,b:Matrix):Matrix {
 const cols=b[0]!.length;
 return a.map(row=>{const out=new Array<number>(cols).fill(0);row.forEach((x,i)=>{if(x)for(let j=0;j<cols;j++)out[j]!+=x*b[i]![j]!;});return out;});
}
// Queries and keys meet in KEY dimensions: one per token, one per place, and one constant.
const KEY=TOKENS+PLACES+1,ANY=KEY-1;
const query=(entries:[number,number,number][])=>weights(WIDTH,KEY,entries.map(([r,c,x])=>[r,c,x*SHARP]));
const key=(entries:[number,number,number][])=>weights(WIDTH,KEY,entries);
const always=tokens.map(t=>[TOK+t,ANY,1] as [number,number,number]);
const readLetter=weights(WIDTH,TOKENS,letters.map(t=>[TOK+t,t,1]));
const voteForIt=(strength:number)=>weights(TOKENS,WIDTH,letters.map(t=>[t,OUT+t,strength]));
const vowels='aeiou'.split('').map(idOf);
const heads:Head[]=[
 // Asks for place i−1 and writes that token into the note.
 {role:'previous',layer:1,q:query(places.slice(1).map(i=>[POS+i,TOKENS+i-1,1])),k:key(places.map(i=>[POS+i,TOKENS+i,1])),
  v:weights(WIDTH,TOKENS,tokens.map(t=>[TOK+t,t,1])),o:weights(TOKENS,WIDTH,tokens.map(t=>[t,NOTE+t,1]))},
 // Asks for an earlier copy of this letter, never itself, and votes weakly for the letter it finds.
 {role:'same',layer:1,q:query([...letters.map(t=>[TOK+t,t,1] as [number,number,number]),...places.map(i=>[POS+i,TOKENS+i,-1] as [number,number,number]),...always]),
  k:key([...letters.map(t=>[TOK+t,t,1] as [number,number,number]),...places.map(i=>[POS+i,TOKENS+i,1] as [number,number,number]),[TOK,ANY,REST]]),v:readLetter,o:voteForIt(.5)},
 // Always looks at the opening letter and votes weakly for it.
 {role:'first',layer:1,q:query(always),k:key([[POS+1,ANY,1]]),v:readLetter,o:voteForIt(.4)},
 // Asks for a place whose note names this letter, and copies the letter standing there.
 {role:'induction',layer:2,q:query([...letters.map(t=>[TOK+t,t,1] as [number,number,number]),...always]),
  k:key([...tokens.map(t=>[NOTE+t,t,1] as [number,number,number]),[TOK,ANY,REST]]),v:readLetter,o:voteForIt(COPY)},
 // Looks only at the current letter and votes for its usual followers.
 {role:'habit',layer:2,q:query(places.map(i=>[POS+i,TOKENS+i,1])),k:key(places.map(i=>[POS+i,TOKENS+i,1])),v:readLetter,
  o:weights(TOKENS,WIDTH,letters.flatMap(t=>habits[ALPHABET[t-1]!]!.split('').map((next,i)=>[t,OUT+idOf(next),HABIT[i]!] as [number,number,number])))},
 // Looks for the latest vowel and votes weakly for common consonants.
 {role:'vowel',layer:2,q:query(always),k:key([...vowels.map(t=>[TOK+t,ANY,1] as [number,number,number]),...places.map(i=>[POS+i,ANY,i*.2] as [number,number,number]),[TOK,ANY,REST]]),
  v:weights(WIDTH,TOKENS,vowels.map(t=>[TOK+t,t,1])),o:weights(TOKENS,WIDTH,vowels.flatMap(t=>'nrst'.split('').map(next=>[t,OUT+idOf(next),.4] as [number,number,number])))},
];
export const layerRoles={1:heads.filter(h=>h.layer===1).map(h=>h.role),2:heads.filter(h=>h.layer===2).map(h=>h.role)};
const transpose=(m:Matrix):Matrix=>m[0]!.map((_,j)=>m.map(row=>row[j]!));
function softmax(scores:number[]):number[] {
 const peak=Math.max(...scores),exp=scores.map(s=>Math.exp(s-peak)),sum=exp.reduce((a,b)=>a+b,0);
 return exp.map(x=>x/sum);
}
export type Run={
 text:string;
 /** patterns[role][i][j]: how much place i looks at place j. Place 0 is the start marker. */
 patterns:Record<Role,Matrix>;
 /** For each place, the letter its note names, if layer 1 left one. */
 notes:(string|undefined)[];
 /** The next letter, most likely first. */
 next:{letter:string;p:number}[];
};
/** Runs the network on lowercase letters. A cut head still computes its pattern, but adds nothing to the stream. */
export function run(text:string,cut:readonly Role[]=[]):Run {
 const ids=[0,...text.split('').map(idOf)];
 let stream:Matrix=ids.map((t,i)=>{const row=new Array<number>(WIDTH).fill(0);row[TOK+t]=1;row[POS+i]=1;return row;});
 const patterns={} as Record<Role,Matrix>;
 for(const layer of [1,2] as const){
  const added=heads.filter(h=>h.layer===layer).map(h=>{
   const scores=multiply(multiply(stream,h.q),transpose(multiply(stream,h.k)));
   // Causal mask: a place can look only at itself and earlier places.
   const pattern=scores.map((row,i)=>softmax(row.map((s,j)=>j>i?-Infinity:s)));
   patterns[h.role]=pattern;
   return cut.includes(h.role)?null:multiply(multiply(pattern,multiply(stream,h.v)),h.o);
  });
  stream=stream.map((row,i)=>row.map((x,d)=>added.reduce((sum,out)=>sum+(out?out[i]![d]!:0),x)));
 }
 const p=softmax(stream.at(-1)!.slice(OUT+1,OUT+TOKENS));
 return {text,patterns,
  notes:stream.map(row=>{const best=letters.reduce((a,b)=>row[NOTE+b]!>row[NOTE+a]!?b:a);return row[NOTE+best]!>.5?ALPHABET[best-1]:undefined;}),
  next:p.map((value,i)=>({letter:ALPHABET[i]!,p:value})).sort((a,b)=>b.p-a.p)};
}
export const answer=(text:string,cut:readonly Role[]=[])=>run(text,cut).next[0]!.letter;
/** The heads whose removal, one at a time, changes the answer. */
export const needed=(text:string):Role[]=>{const full=answer(text);return heads.map(h=>h.role).filter(role=>answer(text,[role])!==full);};
/** Places a head really looks at from the last letter: everything with at least half its largest weight. */
export function looksAt(result:Run,role:Role):number[] {
 const row=result.patterns[role].at(-1)!,most=Math.max(...row);
 return row.flatMap((w,i)=>w>=most/2?[i]:[]);
}
