import assert from 'node:assert/strict';
import test from 'node:test';
import * as api from '../src/components/later/chain-sim.ts';
const seeded=()=>{let s=7;return ()=>(s=(s*48271)%2147483647)/2147483647;};
test('the solver’s problems have the answers the board shows, and a split uses one line per cut',()=>{
 assert.deepEqual(api.problems.map(api.answer),[35,62]);
 assert.deepEqual(api.groups(6,[false,true,false,true,true]),[2,2,1,1]);
 for(const p of api.problems)assert.deepEqual(api.groups(p.ops.length,[]),[p.ops.length]);
});
test('more lines help because crowded operations slip more, and an even split is best on the longer problem',()=>{
 for(let m=2;m<api.SLIP.length;m++)assert.ok(api.SLIP[m]>api.SLIP[m-1]);
 const long=api.problems[1];
 assert.ok(api.chance([6])<.05);assert.ok(api.chance([2,2,1,1])>api.chance([3,1,1,1]));
 assert.equal(api.bestChance(6,4),api.chance([2,2,1,1]));
 assert.equal(api.splitPoints(long,[2,1,2,1]),20);assert.equal(api.splitPoints(long,[3,1,1,1]),10);assert.equal(api.splitPoints(long,[3,3]),0);
});
test('a split that is not the best is told what was off, and only then',()=>{
 const long=api.problems[1];
 assert.equal(api.splitFault(long,[2,2,1,1]),null);
 assert.deepEqual(api.splitFault(long,[3,1,1,1]),{unused:0,most:3});assert.deepEqual(api.splitFault(long,[3,3]),{unused:2,most:3});assert.deepEqual(api.splitFault(long,[2,2,2]),{unused:1,most:2});
});
test('attempts follow the slip rates and land in the right histogram column',()=>{
 const p=api.problems[0],never=()=>.999;
 assert.equal(api.attempt(p,[4],never),35);
 const random=seeded(),many=n=>Array.from({length:4000},()=>api.attempt(p,n,random)).filter(v=>v===35).length/4000;
 // Two slips can cancel out, so the simulated rate may sit a little above the no-slip chance.
 for(const sizes of [[4],[1,1,1,1]]){const rate=many(sizes);assert.ok(rate>api.chance(sizes)-.03&&rate<api.chance(sizes)+.06,`${sizes}: ${rate}`);}
 assert.deepEqual([0,1,4,5,-1,-99].map(api.column),[5,6,6,7,4,0]);
 assert.equal(api.histogram([35,35,36,0],35).reduce((a,b)=>a+b),4);
});
test('the paper’s scores: every model under 10B drops with written steps, and the largest of each family gains',()=>{
 const under=api.scores.filter(s=>s.size<10);
 assert.equal(under.length,7);assert.ok(under.every(s=>s.on<s.off));
 assert.deepEqual([api.small.off,api.small.on,api.large.off,api.large.on],[4.9,4.1,17.9,56.9]);
 assert.equal(api.guessPoints(57,56.9),20);assert.equal(api.guessPoints(0,56.9),0);
 assert.deepEqual([80,60,35,34].map(api.chainStars),[3,2,1,0]);
});
