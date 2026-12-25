// The letter counter behind the Graves chapter: count, predict, pick, feed back.
export const sampleText=`Coffee first, then the inbox. That is the only rule I keep.
The cat sat on my keyboard again and sent a very short email.
I wanted to read one paper tonight and now I have eleven tabs open.
Small wins today: the code ran, the tea was hot, the bus was on time.
Every time I clean my desk I lose the one note I needed.
Reading old papers is like finding a map someone drew before the roads.
The best ideas show up in the shower and leave before the towel.
My plants are doing great because I forgot about them for a week.`;
export const minChars=200, maxChars=6000, order=4, triesPerGame=8, minWords=6, maxLineChars=140;
// Interpolation weights from the longest context (4 characters) down to none.
const mix=[.9,.7,.7,.7,1];
type Counts={total:number;next:Map<string,number>};
export type CharModel={table:Map<string,Counts>;starts:string[];vocab:Set<string>;chars:number};
export const wordsOf=(text:string)=>text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu)??[];
/** "Training" counts which character follows each context of up to four characters. */
export function trainCharModel(raw:string):CharModel {
  // Code points, so an emoji is one symbol and is never cut in half.
  const chars=Array.from(raw.replace(/\r\n?/g,'\n')).slice(0,maxChars),text=chars.join('');
  const table=new Map<string,Counts>();
  for(let i=0;i<chars.length;i++)for(let k=0;k<=order&&k<=i;k++){
    const context=chars.slice(i-k,i).join('');let counts=table.get(context);
    if(!counts)table.set(context,counts={total:0,next:new Map()});
    counts.total++;counts.next.set(chars[i]!,(counts.next.get(chars[i]!)??0)+1);
  }
  const starts=[...text.matchAll(/(?:^|[.!?]\s+|\n)\s*([\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*)/gu)].map(match=>match[1]!);
  return {table,starts:starts.length?starts:wordsOf(text).slice(0,1),vocab:new Set(wordsOf(text).map(word=>word.toLowerCase())),chars:chars.length};
}
/** Next-character probabilities: longer contexts first, with the leftover weight passed to shorter ones. */
export function nextDistribution(model:CharModel,context:string):[string,number][] {
  const p=new Map<string,number>(),recent=Array.from(context).slice(-order);let used=0;
  for(let k=recent.length;k>=0;k--){
    const counts=model.table.get(recent.slice(recent.length-k).join(''));if(!counts)continue;
    const weight=mix[order-k]!*(1-used);
    for(const [char,n] of counts.next)p.set(char,(p.get(char)??0)+weight*n/counts.total);
    used+=weight;
  }
  const total=used||1;return [...p].map(([char,q])=>[char,q/total]);
}
export function withTemperature(distribution:[string,number][],temperature:number):[string,number][] {
  const weights=distribution.map(([char,p])=>[char,Math.pow(p,1/temperature)] as [string,number]);
  const total=weights.reduce((sum,[,w])=>sum+w,0);
  return weights.map(([char,w])=>[char,w/total]);
}
export function random(seed:number){let s=seed>>>0;return ()=>{s=(s+0x6d2b79f5)>>>0;let t=Math.imul(s^(s>>>15),1|s);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};}
/** The letter chosen by a random number between 0 and 1, and whether it ends the line. */
export function pickLetter(choices:[string,number][],draw:number):string {
  let r=draw;
  for(const [char,p] of choices){r-=p;if(r<0)return char;}
  return choices.at(-1)?.[0]??'\n';
}
export const openLine=(model:CharModel,draw:number)=>`${model.starts[Math.floor(draw*model.starts.length)]??''} `;
export const tidy=(line:string)=>line.replace(/\s+/g,' ').trim();
/** Feed one letter back in. The line ends at a line break, at . ! or ?, or when it is too long. */
export function feedBack(line:string,char:string):{line:string;ended:boolean} {
  if(char==='\n')return {line,ended:true};
  const next=line+char;return {line:next,ended:/[.!?]/.test(char)||Array.from(next).length>=maxLineChars};
}
export const chances=(model:CharModel,line:string,temperature:number)=>withTemperature(nextDistribution(model,line),temperature).sort((a,b)=>b[1]-a[1]);
/** The whole loop at once: predict, pick, feed back, until the line ends. */
export function finishLine(model:CharModel,line:string,temperature:number,draw:()=>number):string {
  for(let ended=false;!ended;)({line,ended}=feedBack(line,pickLetter(chances(model,line,temperature),draw())));
  return line;
}
export function generateLine(model:CharModel,temperature:number,seed:number):string {
  const draw=random(seed);return tidy(finishLine(model,openLine(model,draw()),temperature,draw));
}
export function checkLine(model:CharModel,line:string){
  const words=wordsOf(line).map(word=>({word,real:model.vocab.has(word.toLowerCase())}));
  return {words,count:words.length,invented:words.filter(item=>!item.real).map(item=>item.word),allReal:words.every(item=>item.real)};
}
/** Below this the bot mostly copies its text, so a real line earns nothing. The slider starts below it. */
export const braveFrom=.8,startTemperature=.6;
export function lineStars(count:number,temperature:number,allReal:boolean):0|1|2|3 {
  if(!allReal||count<minWords||temperature<braveFrom)return 0;
  return temperature>=1.2&&count>=8?3:temperature>=1?2:1;
}
export type Attempt={line:string;temperature:number;count:number;invented:string[];stars:0|1|2|3};
/** Best line: most stars, then more words, then a hotter temperature. */
export function bestAttempt(attempts:Attempt[]):Attempt|undefined {
  const realShare=(a:Attempt)=>a.count?(a.count-a.invented.length)/a.count:0;
  return [...attempts].sort((a,b)=>b.stars-a.stars||(b.stars?b.count-a.count:realShare(b)-realShare(a))||b.temperature-a.temperature)[0];
}
export const quote=(line:string,limit=90)=>{const chars=Array.from(line);return chars.length>limit?`${chars.slice(0,limit-1).join('').trimEnd()}…`:line;};

/** Text with plenty of brackets, so the counter in the bracket round has seen them close after “ hat”. */
export const bracketText=`The clown (the tall one in the red hat) waved at us. My hat is on the shelf.
He lost his hat at sea. The cat (yes, the one in a hat) slept all day.
She bought gloves, boots and a hat. The guide (green coat, straw hat) told jokes.
Every hat has a story. We met a sailor (no shoes, one hat) by the pier.
I left my scarf (and my best hat) on the bus. That hat was a gift.`;
export const bracketLines={open:'She packed (two maps, a torch and a hat',plain:'She packed two maps, a torch and a hat'};
/** The counter's chance of writing “)” next. */
export const closingChance=(model:CharModel,line:string)=>nextDistribution(model,line).find(([char])=>char===')')?.[1]??0;
