import assert from 'node:assert/strict';
import test from 'node:test';
import * as api from '../src/components/later/reasoning-sim.ts';
test('the puzzle has exactly one path to its target',()=>{
 const p=api.puzzle,s=api.solutions(p);assert.equal(s.length,1);assert.equal(api.valueAt(p,s[0]),p.target);
 assert.equal(api.treeSize(p),40);assert.equal(api.allStates(p).length,40);assert.equal(api.depthFirst(p),10);
});
test('the first group mixes right and wrong answers, and a lucky guess is among the right ones',()=>{
 const list=api.firstGroup();assert.equal(list.length,api.GROUP);
 assert.deepEqual([0,1,2].map(way=>list.filter(a=>a.way===way).map(a=>a.answer===api.KEY).sort().join()),['false,false,false,true','false,true,true','true']);
});
test('whatever the player rewards first, rewarding right answers makes checking the usual way and answers longer',()=>{
 for(let bits=0;bits<256;bits++){
  const history=api.learnFrom(Array.from({length:8},(_,i)=>!!(bits>>i&1))),last=history.at(-1);
  assert.equal(history.length,api.ROUNDS+1);assert.ok(last[2]>.8,`${bits}: ${last}`);assert.ok(api.linesPer(last)>4);
  if(bits===0||bits===255)assert.ok(history[1].every((v,i)=>Math.abs(v-api.FIRST_SHARES[i])<1e-9),'equal rewards teach nothing');
 }
});
test('the three ways are right as often as the deeper section says',()=>{
 let s=1;const random=()=>(s=s*48271%2147483647)/2147483647;
 [.3,.64,.84].forEach((rate,way)=>{let right=0;for(let i=0;i<20000;i++)right+=Number(api.attemptBy(way,random)===api.KEY);assert.ok(Math.abs(right/20000-rate)<.015,`${way}: ${right/20000}`);});
});
test('tree places keep siblings in order and parents over the middle of their children',()=>{
 const p=api.puzzle;
 assert.equal(api.placeOf(p,''),.5);assert.ok(api.placeOf(p,'0')<api.placeOf(p,'1'));assert.ok(Math.abs(api.placeOf(p,'11')-api.placeOf(p,'1'))<1e-9);
});
test('buying attempts extends one pile; voting settles on the popular mistake while a perfect checker finds the right answer',()=>{
 for(const q of [0,1]){
  assert.deepEqual(api.attempts(q,64).slice(0,16),api.attempts(q,16));
  assert.ok(Math.abs(api.questions[q].rates.reduce((a,b)=>a+b)-1)<1e-9);
  assert.equal(api.tally(q,64).reduce((a,b)=>a+b),64);
 }
 assert.equal(api.vote(0,64),0);assert.ok(api.checker(0,64));
 assert.equal(api.vote(1,64),1);assert.ok(api.checker(1,64));
});
test('points come from solving and predicting, never from speed',()=>{
 assert.deepEqual([api.guessPoints(83,83),api.guessPoints(80,83),api.guessPoints(50,93)],[20,14,0]);
 assert.deepEqual([100,60,20,0].map(api.reasoningStars),[3,2,1,0]);
 assert.deepEqual(api.aime,{gpt4o:12,one:74,consensus:83,rerank:93});
});
