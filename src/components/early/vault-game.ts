// "Vault keeper": the player is the gates of one LSTM-style memory cell, c = f·c + i·g, read through the output gate.
export function gatedCell(previous:number,candidate:number,forget:number,input:number,output:number) {
 const kept=forget*previous,written=input*candidate,cell=kept+written;
 return {kept,written,cell,visible:output*Math.tanh(cell)};
}
export type Gates={keep:boolean;write:boolean};
export type Beat={value:number;kind:'code'|'new-code'|'noise'};
// C: the code arrives. N: a new code replaces it. .: a distractor.
// Vault 1 runs slowly and opens with two distractors, so a first-timer can find the gates before the code comes.
export const vaultLevels=[{pattern:'..C..',beatMs:2200},{pattern:'.C.....',beatMs:1400},{pattern:'.C..N....',beatMs:1150}] as const;
export const READ_WINDOW_MS=3000;
export function makeStream(pattern:string,random:()=>number=Math.random):Beat[] {
 const digit=(not:number[])=>{let d=0;do d=1+Math.floor(random()*9);while(not.includes(d));return d;};
 const codes:number[]=[];
 for(const ch of pattern)if(ch!=='.')codes.push(digit(codes));
 let next=0;
 return Array.from(pattern,ch=>ch==='.'?{value:digit(codes),kind:'noise'}:{value:codes[next++]!,kind:next===1?'code':'new-code'});
}
export const expectedCode=(stream:readonly Beat[])=>[...stream].reverse().find(b=>b.kind!=='noise')?.value??0;
export function vaultStep(cell:number,beat:Beat,gates:Gates):number {return gatedCell(cell,beat.value,gates.keep?1:0,gates.write?1:0,1).cell;}
export function runVault(stream:readonly Beat[],gates:readonly Gates[]):number {
 return stream.reduce((cell,beat,i)=>vaultStep(cell,beat,gates[i]??{keep:true,write:false}),0);
}
/** Beats of noise the last code has to outlast before the bell. */
export const holdOf=(pattern:string)=>pattern.length-1-Math.max(pattern.lastIndexOf('C'),pattern.lastIndexOf('N'));
/** The longest hold among the vaults that opened, 0 if none did. */
export const longestHold=(opened:readonly boolean[])=>Math.max(0,...vaultLevels.map((level,i)=>opened[i]?holdOf(level.pattern):0));
// Hochreiter & Schmidhuber 1997, Table 3: a minimal time lag of 1,000 steps with 1,000 distractor symbols, learned after 49,000 sequences.
export const PAPER_HOLD=1000;
// The ideal gate plan: write each code, forget on a replacement, keep everything else out.
export function perfectGates(stream:readonly Beat[]):Gates[] {return stream.map(b=>({keep:b.kind!=='new-code',write:b.kind!=='noise'}));}
/** One star per opened vault. The third is for opening all three without a second try. */
export function vaultStars(opened:number,retries=0):0|1|2|3 {return Math.max(0,Math.min(retries?2:3,opened)) as 0|1|2|3;}
export type Logged={beat:Beat;gates:Gates;before:number;after:number};
export type Fault={kind:'unwritten'|'added'|'noise'|'forgot';at:number};
/** The first thing that went wrong with the code the bell asks for, or nothing if memory still holds it. */
export function vaultFault(log:readonly Logged[]):Fault|undefined {
 const at=log.findLastIndex(l=>l.beat.kind!=='noise'),code=log[at];
 if(!code||log.at(-1)!.after===code.beat.value)return undefined;
 if(!code.gates.write)return {kind:'unwritten',at};
 if(code.gates.keep&&code.before!==0)return {kind:'added',at};
 for(let i=at+1;i<log.length;i++){
  if(!log[i]!.gates.keep)return {kind:'forgot',at:i};
  if(log[i]!.gates.write)return {kind:'noise',at:i};
 }
 return undefined;
}
