import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const cache={};
function load(name){
 if(cache[name])return cache[name];
 const {outputText}=ts.transpileModule(readFileSync(new URL(`../src/components/clip/${name}.ts`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const api=cache[name]={};new Function('require','exports',outputText)(id=>load(id.replace('./','')),api);return api;
}
const E=load('engine'),G=load('game');
test('the contrastive loss is symmetric and its gradient matches finite differences',()=>{
 const s=[[2,-1,.5],[.3,1,0],[-2,.7,1.5]],{loss,grad}=E.contrastive(s);
 const flipped=E.contrastive(s[0].map((_,c)=>s.map(row=>row[c])));assert.ok(Math.abs(loss-flipped.loss)<1e-12);
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const move=h=>{const t=s.map(r=>[...r]);t[i][j]+=h;return E.contrastive(t).loss;};
  assert.ok(Math.abs((move(1e-5)-move(-1e-5))/2e-5-grad[i][j])<1e-6);
  assert.ok(i===j?grad[i][j]<0:grad[i][j]>0,'pairs are pulled, every other cell is pushed');
 }
 assert.ok(Math.abs(E.contrastive([[0,0],[0,0]]).loss-Math.log(2))<1e-12);
});
test('a game is fixed by its seed, holds back one combination per shape and pattern, and asks about near misses',()=>{
 for(let seed=1;seed<=40;seed++){
  const g=G.makeGame(seed);assert.deepEqual(g.pairs,G.makeGame(seed).pairs);assert.deepEqual(g.pictures,G.makeGame(seed).pictures);
  assert.deepEqual([new Set(g.held.map(h=>h.shape)).size,new Set(g.held.map(h=>h.fill)).size],[4,4]);
  assert.equal(E.trainingCombos(g.held).length,24);assert.ok(g.pairs.every(c=>!E.isHeld(g.held,c)));
  const captions=g.pairs.map(E.captionOf);assert.equal(new Set(captions).size,5);
  assert.ok(g.pairs.some(a=>g.pairs.some(b=>a.shape===b.shape&&a.fill===b.fill&&a.size!==b.size)));
  assert.ok(g.order.every((v,i)=>v!==i));
 }
});
test('training is deterministic, learns its pairs and gets some never-shown combinations wrong',()=>{
 const run=()=>{
  const g=G.makeGame(3),t=E.newTrainer(3,g.held),losses=[];
  assert.ok(t.combos.every(c=>!E.isHeld(g.held,c)),'held-back combinations never enter a batch');
  const before=E.examine(t,g.held,E.makeRand(9));
  for(let k=0;k<E.STEPS;k++)losses.push(E.trainStep(t));
  return {g,t,losses,before,after:E.examine(t,g.held,E.makeRand(9))};
 };
 const a=run(),b=run();assert.deepEqual(a.losses,b.losses);assert.deepEqual(a.after,b.after);
 const share=(exam,held)=>{const list=exam.filter(e=>e.held===held);return list.reduce((n,e)=>n+e.right,0)/(list.length*E.TRIALS);};
 assert.ok(share(a.before,false)<.2);assert.ok(share(a.after,false)>.9);
 assert.ok(share(a.after,true)>.2&&share(a.after,true)<.8,'better than guessing, far from solved');
 for(const [i,x] of a.g.pictures.entries()){const u=E.embedPicture(a.t,x),s=a.g.pairs.map(c=>E.dot(u,E.embedCaption(a.t,E.captionOf(c))));assert.equal(s.indexOf(Math.max(...s)),i);}
 const ranked=E.rank(a.t,a.g.pictures[0]);assert.equal(ranked.length,16);assert.ok(Math.abs(ranked.reduce((n,r)=>n+r.share,0)-1)<1e-9);
 const target=G.pickTarget(a.t,a.g.held,E.makeRand(1));assert.equal(E.rank(a.t,target.x)[0].text,target.text,'the picture to fool it with starts out named right');
});
test('scores count correct marks and predictions',()=>{
 assert.equal(G.scoreMarks(new Set(['0:0','1:1','2:2','3:3','4:4'])),5);
 assert.equal(G.scoreMarks(new Set(['0:0','0:1','1:1'])),1);
 assert.equal(G.scoreMarks(new Set([0,1,2,3,4].flatMap(p=>[0,1,2,3,4].map(c=>`${p}:${c}`)))),0,'marking everything earns nothing');
 assert.deepEqual(G.learnedLast({fill:50,size:25,shape:350}),['shape']);assert.deepEqual(G.learnedLast({fill:50,size:25}),['shape']);assert.deepEqual(G.learnedLast({fill:50,size:50,shape:25}),['fill','size']);
 assert.deepEqual([G.named(20,40),G.named(21,40)],[false,true]);
 assert.deepEqual([null,1,8,9,12,13].map(G.foolPoints),[0,2,2,1,1,0]);
 assert.deepEqual([5,6,9,11,12].map(G.clipStars),[0,1,2,3,3]);
});
