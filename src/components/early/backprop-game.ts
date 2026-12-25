// The symmetry network of Rumelhart, Hinton & Williams (Nature 323, 1986, Fig. 1): six inputs, two hidden
// units, one output, trained on all 64 rows with equation (9). Everything the game shows is computed here.
export type Net = number[];
// 17 numbers: lights 1–6 → top hidden unit, its bias, lights 1–6 → bottom hidden unit, its bias, top → answer,
// bottom → answer, answer bias. The paper treats a bias as one more weight, from an input that is always 1.
export const TOP=0,TOP_BIAS=6,BOTTOM=7,BOTTOM_BIAS=13,TOP_OUT=14,BOTTOM_OUT=15,OUT_BIAS=16,SIZE=17;
export const LIGHTS=6,ROWS=64,MIRRORS=8;
/** The paper's settings: ε, α, and starting weights drawn evenly from −0.3 to 0.3. */
export const RATE=.1,MOMENTUM=.9,START=.3,PAPER_SWEEPS=1425;
/** Largest weight the player can set by hand. */
export const LIMIT=12;
/** Our stopping rules, because the paper gives none for this network. The weights printed in its Figure 1 leave
 an error of 0.35, so a run is done when it gets all 64 rows right with an error that low. */
export const DONE_ERROR=.35,PATIENCE=5000;

export type Row = number[];
export const rowOf=(index:number):Row=>Array.from({length:LIGHTS},(_,i)=>(index>>i)&1);
export const indexOf=(row:Row)=>row.reduce((sum,on,i)=>sum+(on<<i),0);
export const isMirror=(row:Row)=>row[0]===row[5]&&row[1]===row[4]&&row[2]===row[3];
export const rows:Row[]=Array.from({length:ROWS},(_,i)=>rowOf(i));
const targets=rows.map(row=>isMirror(row)?1:0);
const squash=(x:number)=>1/(1+Math.exp(-x));

export type Signal = {top:number; bottom:number; out:number};
export function forward(net:Net,row:Row):Signal {
 let top=net[TOP_BIAS]!,bottom=net[BOTTOM_BIAS]!;
 for(let i=0;i<LIGHTS;i++)if(row[i]){top+=net[TOP+i]!;bottom+=net[BOTTOM+i]!;}
 top=squash(top);bottom=squash(bottom);
 return {top,bottom,out:squash(net[TOP_OUT]!*top+net[BOTTOM_OUT]!*bottom+net[OUT_BIAS]!)};
}
/** Adds one row's ∂E/∂w to `into` (equations 4–7) and returns that row's signals. */
function addGradient(net:Net,row:Row,target:number,into:number[]):Signal {
 const signal=forward(net,row),{top,bottom,out}=signal;
 const atOut=(out-target)*out*(1-out);
 const atTop=atOut*net[TOP_OUT]!*top*(1-top),atBottom=atOut*net[BOTTOM_OUT]!*bottom*(1-bottom);
 for(let i=0;i<LIGHTS;i++)if(row[i]){into[TOP+i]!+=atTop;into[BOTTOM+i]!+=atBottom;}
 into[TOP_BIAS]!+=atTop;into[BOTTOM_BIAS]!+=atBottom;
 into[TOP_OUT]!+=atOut*top;into[BOTTOM_OUT]!+=atOut*bottom;into[OUT_BIAS]!+=atOut;
 return signal;
}
const zeros=()=>new Array<number>(SIZE).fill(0);
export function rowGradient(net:Net,row:Row):number[] {const grad=zeros();addGradient(net,row,isMirror(row)?1:0,grad);return grad;}
export type Report = {error:number; right:number; mirrors:number};
/** The paper's total error, E = ½ Σ (y − d)², over all 64 rows, and how many answers land on the right side of ½. */
export function measure(net:Net,grad?:number[]):Report {
 let error=0,right=0,mirrors=0;const scratch=grad??zeros();
 for(let r=0;r<ROWS;r++){
  const target=targets[r]!,{out}=addGradient(net,rows[r]!,target,scratch);
  error+=(out-target)**2/2;
  if((out>.5)===(target===1)){right++;if(target)mirrors++;}
 }
 return {error,right,mirrors};
}
export function gradient(net:Net):number[] {const grad=zeros();measure(net,grad);return grad;}

/** Mulberry32, so a start can be replayed from its seed. */
export function seeded(seed:number):()=>number {
 let a=seed|0;
 return ()=>{a=(a+0x6d2b79f5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
}
export const randomNet=(random:()=>number):Net=>Array.from({length:SIZE},()=>(random()*2-1)*START);

export type Run = {net:Net; speed:number[]; slope:number[]; sweeps:number; report:Report; errors:number[]};
export function startRun(net:Net):Run {const slope=zeros(),report=measure(net,slope);return {net:[...net],speed:zeros(),slope,sweeps:0,report,errors:[report.error]};}
/** One sweep: add up the gradient over all 64 rows, then Δw(t) = −ε ∂E/∂w + α Δw(t−1). Changes `run`. */
export function sweep(run:Run):Run {
 for(let i=0;i<SIZE;i++){run.speed[i]=-RATE*run.slope[i]!+MOMENTUM*run.speed[i]!;run.net[i]!+=run.speed[i]!;}
 run.slope.fill(0);run.sweeps++;run.report=measure(run.net,run.slope);run.errors.push(run.report.error);
 return run;
}
export const learned=(run:Run)=>run.report.right===ROWS&&run.report.error<DONE_ERROR;
export function train(run:Run,limit:number):Run {while(run.sweeps<limit&&!learned(run))sweep(run);return run;}
/** Sweeps since the error last differed from today's by 0.02 or more. */
export function flatFor(run:Run):number {
 const now=run.report.error;let i=run.errors.length-1;
 while(i>0&&Math.abs(run.errors[i-1]!-now)<.02)i--;
 return run.errors.length-1-i;
}
/** A start that is still flat after 5,000 sweeps, for the player who wants to see one. */
export const STUCK_SEED=2;

/** What a trained hidden unit does with each mirrored pair, from the outside in. */
export function pairs(net:Net,unit=TOP):[number,number][] {return [0,1,2].map(i=>[net[unit+i]!,net[unit+LIGHTS-1-i]!]);}
/** Pair sizes relative to the smallest, smallest first. The paper's network is close to 1 : 2 : 4. */
export function ratio(net:Net):number[] {
 const sizes=pairs(net).map(([a,b])=>(Math.abs(a)+Math.abs(b))/2).sort((a,b)=>a-b);
 return sizes.map(size=>size/sizes[0]!);
}
export const isDoubling=(net:Net)=>{const [,middle,large]=ratio(net);return Math.abs(middle!-2)<.25&&Math.abs(large!-4)<.5;};

// Act 2. Each round is a real network: a seeded start, trained for some sweeps, and one row it gets wrong.
export type Round = {seed:number; sweeps:number; row:Row; picks:number[]};
export const blameRounds:Round[]=[
 {seed:3,sweeps:0,row:[1,0,0,0,0,0],picks:[TOP+0,TOP_OUT,BOTTOM+4,BOTTOM+0]},
 {seed:7,sweeps:780,row:[1,0,1,1,0,1],picks:[TOP+1,TOP_OUT,TOP+3,BOTTOM+1]},
 {seed:92,sweeps:2180,row:[1,1,0,1,0,0],picks:[TOP_OUT,BOTTOM+0,TOP+4,TOP+0]},
];
export const roundNet=({seed,sweeps}:Round):Net=>train(startRun(randomNet(seeded(seed))),sweeps).net;
export type Way = 1|-1;
/** The way a weight should move to lower the error, or 0 when the row puts no blame on it. */
export const wayDown=(slope:number):Way|0=>slope===0?0:slope>0?-1:1;
/** Two points for the connection with the largest gradient, one for any that shares the blame; one more for the right way. */
export function blamePoints(grad:number[],picks:number[],pick:number,way:Way):number {
 const most=Math.max(...picks.map(i=>Math.abs(grad[i]!))),mine=Math.abs(grad[pick]!);
 if(mine===0)return 0;
 return (mine===most?2:1)+(way===wayDown(grad[pick]!)?1:0);
}
export const MAX_POINTS=blameRounds.length*3;
/** Guessing gets about 4 of 9, so the first star needs 6: one run in six gets there by luck. */
export const blameStars=(points:number):0|1|2|3=>points>=8?3:points===7?2:points===6?1:0;

/** What the player's own moves did to the error: `lowest` is the best error after any move. */
export type Hand = {start:number; lowest:number; moves:number};
export const handStory=({start,lowest,moves}:Hand)=>moves===0?'still':lowest.toFixed(2)<start.toFixed(2)&&lowest<start?'better':'worse';
