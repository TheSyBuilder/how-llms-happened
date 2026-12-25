import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {createRequire} from './helpers/component-require.mjs';
const real=createRequire(import.meta.url);
// Compiles the module and its own siblings; stylesheets, the game kit and progress are browser-only.
function load(path){const url=new URL(path,import.meta.url),{outputText}=ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,jsxImportSource:'preact'}});const exports={};
 new Function('require','exports',outputText)(id=>/\.css$|\/game\/|\/lib\/progress|i18n\/core/.test(id)?{default:()=>null,markPlayed(){}}:id.startsWith('.')&&!id.endsWith('/i18n/preact')?load(new URL(id+(/FourTimes|ExperimentVisual/.test(id)?'.tsx':'.ts'),url)):real(id),exports);return exports;}
const net=load('../src/components/later/moe-train.ts'),game=load('../src/components/later/moe-game.ts');
const data=net.makeData(JSON.parse(readFileSync(new URL('../public/data/early-vectors.json',import.meta.url),'utf8')).words);
test('the gradient of loss plus balance term matches finite differences',()=>{
 const model=net.makeNet(3,5,4),rows=Array.from({length:40},(_,i)=>i*7),grad=new Float32Array(model.w.length),balance=.7;
 for(let i=0;i<model.w.length;i++)model.w[i]*=3;
 const base=net.run(model,data.train,rows,{capacity:1,balance,grad});assert.ok(base.dropped>0);
 let checked=0;
 for(let i=3;i<model.w.length;i+=41){
  const keep=model.w[i],h=3e-3,at=v=>{model.w[i]=v;const p=net.run(model,data.train,rows,{capacity:1});model.w[i]=keep;return p;};
  const up=at(keep+h),down=at(keep-h);
  if(up.took.join()!==base.took.join()||down.took.join()!==base.took.join())continue;
  const slope=(up.loss+balance*up.aux-down.loss-balance*down.aux)/(2*h);checked++;
  assert.ok(Math.abs(slope-grad[i])<.004+.05*Math.abs(slope),`${i}: ${slope} vs ${grad[i]}`);
 }
 assert.ok(checked>20,`${checked}`);
});
test('a full expert turns tokens away in order and never re-routes them',()=>{
 const model=net.makeNet(2,4,1);model.w.fill(0,model.at.router,model.at.experts);
 const pass=net.run(model,data.test,[0,1,2,3,4,5,6,7],{capacity:1});
 assert.deepEqual(pass.counts,[8,0]);assert.deepEqual([...pass.kept],[1,1,1,1,0,0,0,0]);assert.equal(pass.dropped,.5);
});
test('the numbers printed in the game are the model’s own',()=>{
 const model=net.makeNet(game.EXPERTS,game.HIDDEN,1),source=readFileSync(new URL('../src/components/later/MixtureOfExperts.tsx',import.meta.url),'utf8');
 assert.ok(source.includes(`TOTAL=${net.totalNumbers(model)},USED=${net.usedNumbers(model)}`));
 assert.equal(data.train.n,29895);assert.ok(source.includes('29,895'));
});
test('without the balancing term one expert takes over, and a moderate push beats it, for every seed the game uses',()=>{
 for(let seed=1;seed<=6;seed++){
  const train=balance=>{const job=game.startTraining(data.train,seed,balance);while(!job.done())job.step(50);return job.net;};
  const alone=train(0),lone=game.mark(alone,data.test,false).right;
  assert.equal(game.splitOf(game.biggest(game.mark(alone,data.test))),'one',`seed ${seed}`);
  const shared=game.mark(train(.1),data.test);assert.ok(game.wins(shared,lone),`seed ${seed}: ${shared.right} vs ${lone}, ${shared.dropped}`);
  if(seed<3)for(const push of game.strengths){
   const pass=game.mark(train(push),data.test),side=game.sideOf(push);
   assert.equal(game.wins(pass,lone),side==='good',`seed ${seed} at ${push}`);
   // What a failed run is told: one expert took more than it has room for.
   if(side!=='good')assert.ok(game.biggest(pass)>game.ROOM/game.EXPERTS,`seed ${seed} at ${push}`);
  }
  const fits=Array.from({length:game.EXPERTS},(_,e)=>Math.max(...game.nameFits(data.test,shared,e).map(f=>f.fit)));
  assert.ok(fits.filter(f=>f<.6).length>=6,`most experts should be hard to name: ${fits}`);
 }
});
test('neither the first nor the middle stop of the slider wins',()=>{
 assert.equal(game.sideOf(game.strengths[0]),'weak');assert.equal(game.sideOf(game.strengths[(game.strengths.length-1)/2]),'strong');
});
test('a tie is not a win',()=>{
 assert.ok(!game.beats(.32,.32));assert.ok(game.beats(.322,.32));
 assert.deepEqual([game.moeStars(true,1,false),game.moeStars(true,3,true),game.moeStars(false,3,true),game.moeStars(false,3,false)],[3,2,1,0]);
});
