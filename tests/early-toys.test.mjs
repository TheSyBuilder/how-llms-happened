import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
function logic(name) {
 const source=readFileSync(new URL(`../src/components/early/${name}.ts`,import.meta.url),'utf8');
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}});
 const result={};new Function('exports',outputText)(result);return result;
}
const letter=logic('letter-game'),zero=logic('zero-game'),speech=logic('speech-game'),vector=logic('vector-game'),elman=logic('elman-game'),net=logic('elman-net'),vault=logic('vault-game');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('the Markov counter tallies what followed each pair and backs off on ties',()=>{
 const {predictNext,tallyPairs}=letter;
 assert.deepEqual(tallyPairs([...'ABABA']),{AA:[0,0],AB:[2,0],BA:[0,1],BB:[0,0]});
 assert.equal(predictNext([]).guess,'A');
 assert.equal(predictNext([...'ABABA']).guess,'B');
 assert.deepEqual(predictNext([...'AAB']),{guess:'A',context:'',counts:[2,1]});
 assert.deepEqual(predictNext([...'ABA']),{guess:'B',context:'A',counts:[0,1]});
 assert.equal(predictNext([...'AABBB']).guess,'B');
});
test('a strict alternator is caught almost every time, and the guess never peeks',()=>{
 const {scoreRun,predictNext}=letter,run=Array.from({length:30},(_,i)=>i%2?'B':'A');
 const scored=scoreRun(run);assert.ok(scored.rate>.85,`${scored.rate}`);
 for(let i=0;i<run.length;i++)assert.equal(predictNext(run.slice(0,i)).guess,predictNext(run.slice(0,i)).guess);
 const flipped=[...run];flipped[29]=flipped[29]==='A'?'B':'A';
 assert.equal(scoreRun(flipped).marks.slice(0,29).join(),scored.marks.slice(0,29).join());
});
test('the pattern shown to a player who was not read is one the counter reads',()=>{
 assert.equal(letter.readingOf(letter.scoreRun(letter.patternRun).hits),'read');assert.equal(letter.patternRun.length,30);
});
test('only a score that luck rarely gives counts as being read',()=>{
 const {letterStars,readingOf,coinChance,keyPress,COIN_LOW,COIN_HIGH}=letter;
 near(coinChance(0,30),1);near(coinChance(15,15),155117520/2**30);
 assert.ok(coinChance(COIN_LOW,COIN_HIGH)>.95);assert.ok(coinChance(COIN_HIGH+1,30)<.025);
 assert.deepEqual([9,10,20,21].map(readingOf),['dodged','chance','chance','read']);
 assert.deepEqual([5,15,20,21,22,23,25,26,30].map(letterStars),[3,3,3,2,2,1,1,0,0]);
 assert.deepEqual(['a','B','ArrowLeft','ArrowRight','x'].map(keyPress),['A','B','A','B',undefined]);
});
test('an unseen drink crashes the unsmoothed counter and smoothing keeps the budget at one',()=>{
 const {drinks,drinkProbability,orderBits,crashes,orderKey,counts,pastOrders}=zero;
 assert.equal(orderBits(['tea','tea','coffee'],0)<Infinity,true);
 assert.equal(crashes(['tea','juice','tea']),true);
 assert.equal(orderBits(['milk','tea','tea'],0),Infinity);
 for(const r of [0,.01,.1,.37,.5])near(drinks.reduce((s,d)=>s+drinkProbability(d,r),0),1);
 near(orderBits(['tea'],0),-Math.log2(.6));
 for(const d of drinks)assert.equal(pastOrders.filter(o=>o===d).length,counts[d]);
 assert.equal(orderKey(['juice','tea','tea']),orderKey(['tea','juice','tea']));
});
test('only the drink seen once is new when covered, and Good’s share is the evening’s best reserve',()=>{
 const {pastOrders,newWhenCovered,goodEstimate,evening,eveningBits,unseenCups,bestReserve,zeroStars}=zero;
 assert.deepEqual(pastOrders.filter((_,i)=>newWhenCovered(i)),['cocoa']);near(goodEstimate,.1);
 assert.equal(evening.length,20);assert.equal(unseenCups(evening),2);near(bestReserve,goodEstimate);
 assert.equal(eveningBits(0),Infinity);
 const steps=Array.from({length:50},(_,i)=>(i+1)/100);
 assert.equal(steps.reduce((a,b)=>eveningBits(b)<eveningBits(a)?b:a),.1);
 assert.deepEqual([0,.01,.03,.07,.1,.13,.14,.17,.18,.5].map(zeroStars),[0,1,2,3,3,3,2,2,1,1]);
});
test('n₁/N tracks the unseen share across many samples, though single samples wander',()=>{
 const weights=[50,25,8,...Array(17).fill(1)],total=weights.reduce((a,b)=>a+b);let seed=7;
 const random=()=>(seed=seed*48271%2147483647)/2147483647;let estimate=0,truth=0;
 for(let n=0;n<10000;n++){
  const seen=Array(20).fill(0);
  for(let i=0;i<10;i++){let x=random()*total,k=0;while((x-=weights[k])>0)k++;seen[k]++;}
  estimate+=seen.filter(c=>c===1).length/10;truth+=weights.reduce((sum,w,k)=>sum+(seen[k]?0:w/total),0);
 }
 assert.ok(Math.abs(estimate-truth)/10000<.02,`${estimate/10000} ${truth/10000}`);
});
test('the language model fixes most sound-alike mix-ups but misreads one round',()=>{
 const {speechRounds,decodePhrase,decoderScore,predicted,speechStars}=speech;
 assert.equal(speechRounds.length,6);
 assert.equal(decoderScore(false),2);assert.equal(decoderScore(true),4);
 for(const r of speechRounds)assert.equal(speech.product(r,0)>speech.product(r,1)?0:1,decodePhrase(r,true).pick);
 for(const r of speechRounds)for(const lm of [true,false]){const d=decodePhrase(r,lm);near(d.share[0]+d.share[1],1);}
 const goalie=speechRounds.find(r=>r.cue==='He is');
 assert.equal(decodePhrase(goalie,false).pick,goalie.meant);assert.notEqual(decodePhrase(goalie,true).pick,goalie.meant);
 // Naming what the speaker said, or the louder sound, is not a prediction of the decoder and earns no star.
 const stars=pick=>{const {right,mistakes}=predicted(speechRounds.map(pick));return speechStars(right,mistakes);};
 assert.equal(stars(r=>decodePhrase(r,true).pick),3);
 assert.equal(stars(r=>r.meant),0);assert.equal(stars(r=>decodePhrase(r,false).pick),0);assert.equal(stars(()=>0),0);assert.equal(stars(()=>1),0);
 for(const r of speechRounds)assert.ok(r.context.includes(`${r.cue} ___`));
});
test('word-vector ranks put the secret first and survive rescaling',()=>{
 const {rankFrom,cosine}=vector,{parseVectors}=logic('parse-vectors');
 const vectors=new Int8Array([100,0, 90,20, 0,100, -100,0, 50,0]);
 const data=parseVectors({words:['sea','ocean','money','land','lake'],dim:2},vectors.buffer);
 const {rank,order}=rankFrom(data,0);
 assert.equal(rank[0],0);assert.equal(rank[4],1);assert.equal(order.at(-1),3);
 near(cosine(data,0,4),1);near(cosine(data,0,3),-1);
 assert.throws(()=>parseVectors({words:['a'],dim:3},new Int8Array(2).buffer));
});
test('daily secrets are deterministic, cycle through every word and guesses forgive plurals',()=>{
 const {dayNumber,secretFor,secrets,normalizeGuess}=vector;
 assert.equal(dayNumber(new Date(2026,10,1,23,30)),1);assert.equal(dayNumber(new Date(2026,10,18,0,5)),18);
 assert.equal(new Set(Array.from({length:secrets.length},(_,d)=>secretFor(d))).size,secrets.length);
 const has=w=>['cat','city','box'].includes(w);
 assert.deepEqual(['Cats',' city ','cities','boxes','dog',''].map(w=>normalizeGuess(w,has)),['cat','city','city','box',undefined,undefined]);
});
test('closest-word stars, hints and the spoiler-free strip',()=>{
 const {vectorStars,shareStrip,hintRank}=vector;
 assert.deepEqual([[true,9],[true,10],[true,24],[true,25],[false,3]].map(([s,n])=>vectorStars(s,n)),[3,2,2,1,0]);
 assert.equal(shareStrip([400,60,8,0]),'⬜🟨🟧🟩');
 assert.equal([...shareStrip(Array(40).fill(500))].length,26);
 assert.equal(hintRank(undefined,5000),100);assert.equal(hintRank(9,5000),4);assert.equal(hintRank(1,5000),1);
});
test('listening harder keeps the clue longer, and hard enough keeps it for good',()=>{
 const {clueTrace,clueLife,lean,listening,LEAN,NEVER,SHOWN,laterFillers,CLUE}=elman;
 const lives=listening.map(w=>clueLife(clueTrace(w)));
 assert.deepEqual(lives,[4,9,NEVER]);assert.ok(lives.every(n=>n>SHOWN));near(lean(0),.5);
 // No bar sits on the line, and once lost the clue stays lost, so every bet has a clear answer.
 for(const [i,w] of listening.entries()){const t=clueTrace(w);t.forEach((h,k)=>assert.ok(k<=lives[i]?lean(h)>LEAN+.01:lean(h)<LEAN-.01,`${w} ${k} ${lean(h)}`));}
 // At 1.5 a new clue cannot turn it. At 0.9 it can.
 const after=w=>clueTrace(w,laterFillers.map(f=>f[1]),-CLUE,clueTrace(w).at(-1));
 assert.ok(after(1.5).every(h=>lean(h)>.5)&&lean(after(1.5).at(-1))>.9);assert.ok(after(.9).every(h=>lean(h)<.5));
});
test('elman bets score by distance, a clue that never fades needs the exact call, and cuts cost when wrong',()=>{
 const {betPoints,cutPoints,elmanStars,NEVER}=elman;
 assert.deepEqual([[6,6],[5,6],[8,6],[12,6],[NEVER,NEVER],[11,NEVER]].map(([b,a])=>betPoints(b,a)),[3,2,1,0,3,0]);
 assert.deepEqual(cutPoints([4,10,11],[4,10,14]),{hits:2,wrong:1,points:1});assert.equal(cutPoints([1,2,3],[4]).points,0);
 assert.deepEqual([18,15,14,10,9,6,5].map(n=>elmanStars(n,18)),[3,3,2,2,1,1,0]);
});
test('the letter reader learns to be surprised where words begin',()=>{
 const reader=net.letterReader(),before=reader.pass(false);
 for(let i=0;i<net.PASSES;i++)reader.pass(true);
 const after=reader.pass(false);
 assert.equal(reader.text.length,6322);
 assert.ok(net.startsStandOut(before,reader.starts)<.7);assert.ok(net.startsStandOut(after,reader.starts)>.96);
 for(const [from,size] of net.stretches){
  const starts=reader.starts.filter(i=>i>from&&i<from+size),rest=Array.from({length:size-1},(_,i)=>from+1+i).filter(i=>!starts.includes(i));
  assert.equal(starts.length,6);assert.ok(reader.starts.includes(from)&&reader.starts.includes(from+size));
  assert.ok(Math.min(...starts.map(i=>after[i]))>Math.max(...rest.map(i=>after[i]))+.05);
 }
});
test('LSTM gates: keep protects, write adds, keep off forgets',()=>{
 const {gatedCell,vaultStep}=vault;
 near(gatedCell(1,-1,1,0,1).cell,1);near(gatedCell(1,-1,1,0,0).visible,0);near(gatedCell(1,-1,0,1,1).cell,-1);near(gatedCell(1,-1,.8,.5,1).cell,.3);
 const noise={value:4,kind:'noise'};
 assert.equal(vaultStep(7,noise,{keep:true,write:false}),7);
 assert.equal(vaultStep(7,noise,{keep:true,write:true}),11);
 assert.equal(vaultStep(7,noise,{keep:false,write:false}),0);
});
test('every vault can be opened, holding is not unlimited, and later vaults are harder',()=>{
 const {makeStream,vaultLevels,expectedCode,runVault,perfectGates,vaultStars}=vault;
 let seed=1;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let n=0;n<50;n++)for(const level of vaultLevels){
  const stream=makeStream(level.pattern,random),code=expectedCode(stream);
  assert.equal(stream.length,level.pattern.length);
  assert.equal(runVault(stream,perfectGates(stream)),code);
  assert.notEqual(runVault(stream,stream.map(()=>({keep:true,write:true}))),code);
  assert.ok(stream.filter(b=>b.kind==='noise').every(b=>b.value!==code));
 }
 const counts=vaultLevels.map(l=>l.pattern.split('').filter(c=>c==='.').length);
 assert.ok(counts[0]<counts[1]&&counts[1]<counts[2]);assert.ok(vaultLevels[2].beatMs<vaultLevels[0].beatMs);
 const replaced=makeStream('.C..N....',random);assert.equal(runVault(replaced,replaced.map(b=>({keep:true,write:b.kind!=='noise'}))),replaced.find(b=>b.kind==='code').value+expectedCode(replaced));
 assert.deepEqual([0,1,2,3].map(n=>vaultStars(n)),[0,1,2,3]);
});
test('a failed vault names what went wrong with the code',()=>{
 const {vaultFault,vaultStep,vaultStars}=vault;
 const beat=(value,kind='noise')=>({value,kind}),run=steps=>{let cell=0;return steps.map(([b,keep,write])=>{const gates={keep,write},before=cell;cell=vaultStep(cell,b,gates);return {beat:b,gates,before,after:cell};});};
 const code=beat(2,'code'),fresh=beat(6,'new-code'),noise=beat(4);
 assert.equal(vaultFault(run([[code,true,true],[noise,true,false]])),undefined);
 assert.deepEqual(vaultFault(run([[code,true,false],[noise,true,false]])),{kind:'unwritten',at:0});
 assert.deepEqual(vaultFault(run([[code,true,true],[fresh,true,true],[noise,true,false]])),{kind:'added',at:1});
 assert.deepEqual(vaultFault(run([[code,true,true],[fresh,true,false]])),{kind:'unwritten',at:1});
 assert.deepEqual(vaultFault(run([[code,true,true],[noise,true,true]])),{kind:'noise',at:1});
 assert.deepEqual(vaultFault(run([[code,true,true],[noise,false,false]])),{kind:'forgot',at:1});
 assert.equal(vaultStars(3,1),2);assert.equal(vaultStars(3),3);assert.equal(vaultStars(1,4),1);
});
test('vault 1 starts with noise, and the hold is counted from the last code',()=>{
 const {vaultLevels,holdOf,longestHold}=vault;
 assert.ok(vaultLevels[0].pattern.startsWith('..'));assert.deepEqual(vaultLevels.map(l=>holdOf(l.pattern)),[2,5,4]);
 assert.equal(longestHold([true,false,true]),4);assert.equal(longestHold([false,false,false]),0);
});
