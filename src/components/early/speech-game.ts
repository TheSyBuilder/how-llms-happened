// "Wreck a nice beach": six sentences. The player sees what was said and predicts what a decoder writes when it
// multiplies a sound score by a language score that depends only on the two words before the phrase.
export type SpeechRound={context:string;cue:string;sounds:string;options:[string,string];meant:0|1;acoustic:[number,number];prior:[number,number];why:string};
// acoustic: invented P(sound | phrase); prior: invented P(phrase | the two words before it).
export const speechRounds:SpeechRound[]=[
 {context:'Our new lab computer listens and types what you say. At last it can ___.',cue:'it can',sounds:'wreck a nice speech',options:['wreck a nice beach','recognize speech'],meant:1,acoustic:[.6,.4],prior:[.08,.92],why:'The sound leaned to the beach. But few things “can wreck a nice beach”, so the language score turned it around.'},
 {context:'It is so hot today. Two scoops of ___, please.',cue:'scoops of',sounds:'ice scream',options:['ice cream','I scream'],meant:0,acoustic:[.35,.65],prior:[.95,.05],why:'“I scream” fitted the sound better. After “scoops of”, ice cream is so likely that it won anyway.'},
 {context:'Our goalie never smiles and never lets a goal in. He is ___.',cue:'He is',sounds:'an ice man',options:['a nice man','an ice man'],meant:1,acoustic:[.3,.7],prior:[.9,.1],why:'After “He is”, a nice man is the common phrase, and that beat a good sound match.'},
 {context:'A man in a green hat is dancing on the bus. Look at ___.',cue:'Look at',sounds:'this guy',options:['the sky','this guy'],meant:1,acoustic:[.25,.75],prior:[.55,.45],why:'Both phrases often follow “Look at”, so the language score hardly helped. The sound decided.'},
 {context:'The power is out again. Please light the ___.',cue:'light the',sounds:'for candles',options:['fork handles','four candles'],meant:1,acoustic:[.55,.45],prior:[.1,.9],why:'The two phrases sound almost the same. People light candles and not forks, so the language score decided.'},
 {context:'The wind tore a hole in our boat’s canvas. We need a new ___.',cue:'a new',sounds:'sale',options:['sale','sail'],meant:1,acoustic:[.5,.5],prior:[.8,.2],why:'The two words sound the same, so only the language score counts. After “a new”, sale is the more common word.'},
];
export function decodePhrase(round:SpeechRound,useLanguage:boolean):{scores:[number,number];share:[number,number];pick:0|1} {
 const scores:[number,number]=[round.acoustic[0]*(useLanguage?round.prior[0]:.5),round.acoustic[1]*(useLanguage?round.prior[1]:.5)];
 const total=scores[0]+scores[1];
 return {scores,share:[scores[0]/total,scores[1]/total],pick:scores[0]>=scores[1]?0:1};
}
/** One candidate's sum as the board shows it: sound × language, before any rescaling. */
export const product=(round:SpeechRound,option:0|1)=>round.acoustic[option]*round.prior[option];
export function decoderScore(useLanguage:boolean,rounds:readonly SpeechRound[]=speechRounds):number {
 return rounds.filter(r=>decodePhrase(r,useLanguage).pick===r.meant).length;
}
/** How many of the decoder's picks the player predicted, and how many of those were the decoder's own mistakes. */
export function predicted(answers:readonly (0|1)[],rounds:readonly SpeechRound[]=speechRounds) {
 const hits=rounds.filter((r,i)=>answers[i]===decodePhrase(r,true).pick);
 return {right:hits.length,mistakes:hits.filter(r=>decodePhrase(r,true).pick!==r.meant).length};
}
/** Always naming what the speaker said gets 4 of 6 without reading the scores, so it earns nothing: a star needs one of the mistakes. */
export function speechStars(right:number,mistakes:number):0|1|2|3 {return mistakes===0?0:right>=6?3:right===5?2:right===4?1:0;}
