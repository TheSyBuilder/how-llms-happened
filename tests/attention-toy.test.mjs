import assert from 'node:assert/strict';
import test from 'node:test';
import {plainModule,shippedVectors} from './helpers/plain-module.mjs';
const head=plainModule('components/attention-head.ts'),my=plainModule('lib/my-sentence.ts'),data=shippedVectors();
const rows=head.projection(data),kindsFor=word=>head.kindsOf(data,rows,data.index.get(word));
const scene=(text,extra={})=>{const words=my.sentenceWords(text).map(w=>w.key).filter(w=>data.index.has(w));return {words,kinds:words.map(kindsFor),head:1,causal:false,position:false,...extra};};
const near=(a,b,what)=>assert.ok(Math.abs(a-b)<1e-9,`${what??''} ${a} != ${b}`);
const sentences=[my.DEFAULT_SENTENCE,...my.EXAMPLES,'My sleepy dog dreams about cheese and music','Every student wants more money'];
test('each group of words scores highest on its own row',()=>{
 for(const row of rows)near(Math.hypot(...row),1);
 for(const [word,kind] of [['dog','animals'],['bread','food'],['river','nature'],['doctor','people']])assert.equal(head.KINDS[kindsFor(word).indexOf(Math.max(...kindsFor(word)))].label,kind);
});
test('a share is the softmax of query times key over the square root of the width',()=>{
 for(const extra of [{},{head:2},{position:true},{causal:true}]){
  const s=scene(my.DEFAULT_SENTENCE,extra),{queries,keys,scores,shares,outputs}=head.attend(s);
  assert.equal(queries[0].length,head.WIDTH);
  s.words.forEach((_,i)=>{
   near(scores[i][1],queries[i].reduce((sum,q,d)=>sum+q*keys[1][d],0));
   const weights=scores[i].map((v,j)=>extra.causal&&j>i?0:Math.exp(v/Math.sqrt(12))),total=weights.reduce((a,b)=>a+b,0);
   weights.forEach((w,j)=>near(shares[i][j],w/total));
   near(shares[i].reduce((a,b)=>a+b,0),1);
   near(outputs[i][0],shares[i].reduce((sum,share,j)=>sum+share*s.kinds[j][0],0));
  });
 }
});
test('without places, word order changes nothing; with places it does',()=>{
 for(const [position,same] of [[false,true],[true,false]]){
  const s=scene(my.DEFAULT_SENTENCE,{position}),before=head.attend(s).shares,after=head.attend(head.swapWords(s,2,8)).shares;
  const at=i=>i===2?8:i===8?2:i,gap=Math.max(...before.flatMap((row,i)=>row.map((share,j)=>Math.abs(share-after[at(i)][at(j)]))));
  assert.equal(gap<1e-9,same,`largest change ${gap}`);
 }
});
test('every question about every sentence has an answer the numbers support',()=>{
 for(const text of sentences){
  const {words,kinds}=scene(text),rounds=head.buildRounds(words,kinds,kindsFor);
  assert.deepEqual(rounds.map(r=>r.id),['match','future','swap','place','change','partner']);
  for(const r of rounds){
   assert.ok(r.answers.length>0,`${text}: ${r.id}`);
   const shares=head.attend(r.after).shares[r.from];
   if(r.hide)for(const j of r.answers){assert.notEqual(j,r.from);assert.ok(shares.every((s,k)=>words[k]===words[r.from]||s<=shares[j]+1e-6),`${text}: ${r.id}`);assert.ok(r.id!=='future'||j<r.from);}
   if(r.id==='swap')near(head.attend(r.before).shares[r.from][r.watch],shares[r.other]);
   if(r.id==='place'){const change=shares[r.other]-head.attend(r.before).shares[r.from][r.watch];assert.equal(r.answers[0],Math.abs(change)<.0005?'same':change>0?'more':'less');}
   if(r.id==='change')assert.equal(r.options[r.answers[0]].share,Math.max(...r.options.map(o=>o.share)));
  }
 }
});
test('the shortest playable sentence still gets six questions',()=>{
 const {words,kinds}=scene('hungry dog near bread');
 assert.equal(head.playable(words),true);assert.equal(head.playable(['the','the','cat','sat']),false);
 assert.equal(head.buildRounds(words,kinds,kindsFor).length,6);
});
test('stars need more than guessing',()=>assert.deepEqual([0,1,2,3,4,5,6].map(head.headStars),[0,0,1,1,2,2,3]));
test('the ending depends on the score',()=>{
 const endings=[0,3,6].map(head.headEnding);
 assert.equal(new Set(endings).size,3);
});
