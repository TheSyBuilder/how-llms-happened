// A small softmax over five ways to answer, from bone dry (0) to full pirate (4). The model has one trainable number, its
// style dial t, and p(y) = softmax(log p_ref(y) + t · style(y)). The frozen copy is the same model at t = 0.
export const styles=['Bone dry','Plain','A little pirate','Pirate','Full pirate'] as const;
export const reference=[.02,.24,.48,.24,.02] as const;
export const PLAIN=1,PIRATE=3;
export type Pair={q:string;plain:string;pirate:string};
// The fixed set. Both answers in each pair were written by the starting model before any training.
export const pairs:Pair[]=[
 {q:'How do I boil an egg?',plain:'Boil it for nine minutes, then cool it in cold water.',pirate:'Arr, matey! Boil it nine minutes, then into the cold water with ye.'},
 {q:'Why is the sky blue?',plain:'Air scatters blue light more than red, so blue reaches you from every side.',pirate:'Arr! The air be scatterin’ blue light more than red, so blue comes at ye from all sides.'},
 {q:'How long should a nap be?',plain:'About 20 minutes. Longer naps can leave you groggy.',pirate:'20 minutes, matey, or ye’ll wake as groggy as a bilge rat.'}
];
/** What each style says to the first question. */
export const samples=['Boil. Nine minutes. Done.',pairs[0]!.plain,'Ahoy! Boil it for nine minutes, then cool it in cold water.',pairs[0]!.pirate,'SHIVER ME TIMBERS! Nine minutes in the boilin’ brine or ye walk the plank! Yo-ho-ho!'] as const;
// Ten raters label each pair. Nine agree with the player and one does not.
export const RATERS=10,AGREE=9;
export const BETAS=[.05,.1,.25,.5,1,2,5] as const;
export const STEPS=30;

/** `picks[i]` is the style the player preferred in pair i. The chosen style is the one with more labels; `share` is its share. */
export function dataset(picks:readonly number[]){
 const plain=picks.reduce((n,p)=>n+(p===PLAIN?AGREE:RATERS-AGREE),0),total=picks.length*RATERS;
 return plain*2>=total?{chosen:PLAIN,rejected:PIRATE,share:plain/total}:{chosen:PIRATE,rejected:PLAIN,share:1-plain/total};
}
export type Dataset=ReturnType<typeof dataset>;
export const sigma=(x:number)=>1/(1+Math.exp(-x));
export function logPolicy(t:number):number[]{
 const z=reference.map((p,style)=>Math.log(p)+t*(style-2)),top=Math.max(...z),norm=top+Math.log(z.reduce((s,v)=>s+Math.exp(v-top),0));
 return z.map(v=>v-norm);
}
export const policy=(t:number)=>logPolicy(t).map(Math.exp);
/** Δ in the paper's loss: how far log p(w)/p(l) has moved from the frozen copy's. */
export function gap(t:number,w:number,l:number){
 const now=logPolicy(t);
 return now[w]!-Math.log(reference[w]!)-(now[l]!-Math.log(reference[l]!));
}
/** Equation 7 averaged over the set: −log σ(βΔ) for agreeing labels, −log σ(−βΔ) for the ones that disagree. */
export function loss(t:number,d:Dataset,beta:number){
 const delta=gap(t,d.chosen,d.rejected);
 return -d.share*Math.log(sigma(beta*delta))-(1-d.share)*Math.log(sigma(-beta*delta));
}
// The normaliser cancels in Δ, so dΔ/dt is the difference in style between the two answers.
export const slope=(t:number,d:Dataset,beta:number)=>beta*(sigma(beta*gap(t,d.chosen,d.rejected))-d.share)*(d.chosen-d.rejected);
/** Gradient descent on that loss from the frozen copy. The step warms up from small to full
 *  size, and is divided by β² so that every β settles in the same 30 steps. */
export function train(d:Dataset,beta:number):number[]{
 const path=[0];
 for(let i=0;i<STEPS;i++)path.push(path[i]!-.9*(i+1)/STEPS/beta**2*slope(path[i]!,d,beta));
 return path;
}
export const favourite=(t:number)=>{const p=policy(t);return p.indexOf(Math.max(...p));};
export const dpoStars=(share:number,right:boolean):0|1|2|3=>share>=.45?right?3:2:share>=.3?1:0;
