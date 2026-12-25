import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const exports={};
new Function('exports',ts.transpileModule(readFileSync(new URL('../src/components/later/agent-sim.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(exports);
const api=exports;
const run=(sets,ids)=>{let state=api.start(sets);const trace=[];for(const id of ids){const move=api.moves(state).find(m=>m.id===id);assert.ok(move,`${id} not offered after ${trace.map(m=>m.id)}`);trace.push(move);state=move.next;}return {state,trace,last:trace.at(-1)};};
test('six well-chosen thoughts get the bill accepted, for every party size',()=>{
 for(const sets of [2,3,4]){
  const {last,state}=run(sets,['search','ginza','total','rate','divide','answer']);
  assert.ok(last.done);assert.equal(last.seen,'Accepted.');assert.equal(state.usd,api.correctUsd(sets));
 }
 assert.equal(api.correctUsd(3),94.6);assert.equal(api.actOnlyUsd(3),86);
});
test('no run is accepted in fewer than six steps, and a wrong answer never ends the game',()=>{
 let states=[api.start(3)];
 for(let step=1;step<=6;step++){
  const next=[];
  for(const state of states)for(const move of api.moves(state)){
   if(move.done)assert.equal(step,6);
   if(/^Answer/.test(move.action)&&!move.done)assert.match(move.seen,/^Not accepted\./);
   if(!move.done)next.push(move.next);
  }
  states=[...new Map(next.map(s=>[JSON.stringify(s),s])).values()];
 }
});
test('from any state the player can reach, the right answer is still reachable',()=>{
 const seen=new Map([[JSON.stringify(api.start(3)),api.start(3)]]),queue=[...seen.values()],edges=new Map(),goal=new Set();
 while(queue.length){const state=queue.shift(),key=JSON.stringify(state);for(const move of api.moves(state)){if(move.done){goal.add(key);continue;}const to=JSON.stringify(move.next);edges.set(to,[...(edges.get(to)??[]),key]);if(!seen.has(to)){seen.set(to,move.next);queue.push(move.next);}}}
 const back=[...goal],ok=new Set(goal);while(back.length)for(const from of edges.get(back.pop())??[])if(!ok.has(from)){ok.add(from);back.push(from);}
 assert.equal(ok.size,seen.size);assert.ok(seen.size<200);
 for(const state of seen.values()){const list=api.moves(state);assert.ok(list.length>=2&&list.length<=4,JSON.stringify(state));assert.equal(new Set(list.map(m=>m.thought)).size,list.length);}
});
test('each slip brings its own observation to react to',()=>{
 assert.match(run(3,['search','ginza','bare','rate','divide','answer']).last.seen,/10% service/);
 assert.match(run(3,['search','first','total','rate','divide','answer']).last.seen,/Ginza/);
 assert.match(run(3,['guess','rate','divide','answer']).last.seen,/menu/);
 assert.match(run(3,['search','ginza','total','rough','answer']).last.seen,/rate/);
 assert.ok(run(3,['search','ginza','bare','rate','divide','answer','total','divide','answer']).last.done);
});
test('the useful thought is not always listed first',()=>{
 let state=api.start(3);const places=['search','ginza','total','rate','divide','answer'].map((id,step)=>{const list=api.shuffled(api.moves(state),step,3);const at=list.findIndex(m=>m.id===id);state=list[at].next;return at;});
 assert.ok(places[0]!==0&&new Set(places).size>1,places.join());
});
test('the run without thoughts repeats a search, drops the service charge and is turned away',()=>{
 const trace=api.actOnly(3);assert.equal(trace[0].action,trace[1].action);assert.ok(trace.every(e=>!e.thought));assert.match(trace.at(-1).action,/86\.00/);
 assert.deepEqual([6,7,8,9,10].map(n=>api.agentStars(n,true)),[3,2,2,1,1]);assert.equal(api.agentStars(6,false),0);
});

test('a new guess replaces the old amounts, so a stale answer cannot be handed in again',()=>{
 // The seven picks from the play review: the last one used to leave $115.50 on the table.
 const {state,last}=run(3,['guess','early','rough','answer','rate','answer','another']);
 assert.equal(last.seen,'¥12,000');assert.equal(state.usd,null);assert.ok(!api.moves(state).some(m=>m.id==='answer'));
 const seen=new Map(),queue=[api.start(3)];
 while(queue.length){const s=queue.shift(),key=JSON.stringify(s);if(seen.has(key))continue;seen.set(key,s);queue.push(...api.moves(s).filter(m=>!m.done).map(m=>m.next));}
 for(const s of seen.values()){
  if(s.usd!==null)assert.ok([api.RATE,api.ROUGH_RATE].some(rate=>s.usd===Math.round(s.yen/rate*100)/100),JSON.stringify(s));
  if(s.yen!==null)assert.ok([1,api.SERVICE].some(rate=>s.yen===Math.round(s.sets*s.price*rate)),JSON.stringify(s));
 }
});
test('nothing mentions the service charge before a menu has been read',()=>{
 for(const sets of [2,3,4])for(const move of api.moves(api.start(sets)))assert.doesNotMatch(`${move.thought} ${move.action}`,/service|1\.10/);
});
test('the result speaks to the run the player made',()=>{
 const detail=(ids,solved)=>api.agentDetail(run(3,ids).trace,solved);
 assert.match(detail(['search','ginza','total','rate','divide','answer'],true),/^You looked up every number/);
 assert.match(detail(['rate','search','again','ginza','total','divide','answer'],true),/1 step was more/);
 assert.match(detail(['search','ginza','bare','rate','divide','answer','total','divide','answer'],true),/^You left out the 10% service\. .*put it right/);
 assert.match(detail(['guess','rate','divide','answer'],false),/^You guessed the price of a set .*turned away/);
 assert.match(detail(['search','ginza','total','early'],false),/^You handed in yen/);
 assert.match(detail(['search','again','again'],false),/every step before/);
});
