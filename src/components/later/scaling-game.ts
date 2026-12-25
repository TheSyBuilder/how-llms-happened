// Kaplan et al. (2020), Table 5 and equations 1.1–1.2: loss = (scale / amount) ^ exponent, measured in nats.
export const sizeLaw={scale:8.8e13,exponent:.076};
export const textLaw={scale:5.4e13,exponent:.095};
export type Law=typeof sizeLaw;
export const lossOf=(law:Law,amount:number)=>(law.scale/amount)**law.exponent;
export type Bet={id:'size'|'text';law:Law;known:number[];target:number};
// Every amount lies inside the range the paper measured: 768 to 1.5B parameters, 22M to 23B tokens.
export const bets:[Bet,Bet]=[
 {id:'size',law:sizeLaw,known:[1e6,3e6,1e7,3e7,1e8],target:1e9},
 {id:'text',law:textLaw,known:[3e7,1e8,3e8,1e9],target:2e10}
];
export const LOW=1,HIGH=5;
export const startGuess=(bet:Bet)=>Math.round(lossOf(bet.law,bet.known.at(-1)!)*50)/50;
// How far the guess is from the published fit, in percent.
export const missBy=(bet:Bet,guess:number)=>Math.abs(guess/lossOf(bet.law,bet.target)-1)*100;
// Position of a value between two ends, on an ordinary axis or on one where equal steps multiply.
export const place=(value:number,from:number,to:number,log:boolean)=>log?Math.log(value/from)/Math.log(to/from):(value-from)/(to-from);

// Round two follows Schaeffer et al. (2023), section 2: per-token loss (N/c)^-a, chance of a right token p = e^-loss,
// chance that all L tokens are right p^L. The two constants are ours; the arithmetic is exact.
export const family=Array.from({length:9},(_,i)=>10**(8+i/2));
export const perToken=(size:number)=>Math.exp(-.92*(size/1e8)**-.3);
export type Score='token'|'whole';
export const scoreOf=(p:number,score:Score,length:number)=>score==='whole'?p**length:p;
export const curve=(score:Score,length:number)=>family.map(n=>scoreOf(perToken(n),score,length));
export const FLAT=.02,HIGH_END=.25,MAX_LENGTH=40;
// A "jump": the five smallest models score 2% or less and the largest at least 25%.
export const looksSudden=(values:number[])=>values.slice(0,5).every(v=>v<=FLAT)&&values.at(-1)!>=HIGH_END;
export const QUESTION={p:.9,length:20,options:[90,50,12,1]};
export const rightOption=Math.round(QUESTION.p**QUESTION.length*100);
// Three calls: the second prediction, within 3% of the fit, and the two questions of part 2. A near miss on the prediction still earns a star.
export const NEAR=3;
export const rightCalls=(miss:number,right:number)=>(miss<=NEAR?1:0)+right;
export function scalingStars(miss:number,right:number):0|1|2|3{return Math.max(rightCalls(miss,right),miss<=8?1:0) as 0|1|2|3;}
