import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {createRequire} from './helpers/component-require.mjs';
const real=createRequire(import.meta.url);
// Compiles the module and its own siblings; stylesheets, the game kit and progress are browser-only.
function load(path){const url=new URL(path,import.meta.url),{outputText}=ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,jsxImportSource:'preact'}});const exports={};
 new Function('require','exports',outputText)(id=>/\.css$|\/game\/|\/lib\/progress|i18n\/core/.test(id)?{default:()=>null,markPlayed(){}}:id.startsWith('.')&&!id.endsWith('/i18n/preact')?load(new URL(id+(/FourTimes|ExperimentVisual/.test(id)?'.tsx':'.ts'),url)):real(id),exports);return exports;}
const api=load('../src/components/later/Chinchilla.tsx'),visual=load('../src/components/ExperimentVisual.tsx'),four=load('../src/components/later/FourTimes.tsx');
test('the refitted law puts Gopher’s budget optimum near Chinchilla, about 20 tokens per parameter',()=>{
 const c=api.budgets[2].compute,n=api.optimalParams(c),ratio=api.tokensFor(c,n)/n;
 assert.ok(n>60e9&&n<85e9,`${n}`);assert.ok(ratio>15&&ratio<25,`${ratio}`);
 for(const b of api.budgets){const best=api.optimalParams(b.compute);for(const f of [.5,2])assert.ok(api.lossGap(best*f,b.compute)>0);}
});
test('the score is the share of compute a perfect split would need for the same loss',()=>{
 for(const b of api.budgets){
  assert.equal(api.roundScore(api.optimalParams(b.compute),b.compute),100);
  for(const f of [.2,.5,2,5]){
   const params=api.optimalParams(b.compute)*f,share=api.roundScore(params,b.compute)/100,less=b.compute*share,best=api.optimalParams(less);
   assert.ok(Math.abs(api.lossAt(best,api.tokensFor(less,best))-api.lossAt(params,api.tokensFor(b.compute,params)))<.002);
  }
 }
 assert.ok(Math.abs(api.lossGap(280e9,api.budgets[2].compute)-.019)<.0005);assert.equal(api.gopherScore(),53);
 const starts=api.budgets.map(b=>api.roundScore(10**b.start,b.compute));
 assert.ok(starts.every(s=>s>10&&s<50),`the slider starts off the answer, but not at the worst end: ${starts}`);
 assert.equal(api.chinchillaStars(starts.reduce((a,b)=>a+b)),0);assert.ok(api.budgets.every(b=>b.start>8.5&&b.start<api.maxLog-.3));
 assert.ok(api.roundScore(2.8e9,1e21)>api.roundScore(4.74e9,1e21));
 assert.deepEqual([285,240,150,149].map(api.chinchillaStars),[3,2,1,0]);
 assert.equal(Math.round(api.crowdYears(1e21)/100)*100,4000);
});
test('the budget box grows with the budget at the same slider position and stays on the map',()=>{
 let before=0;
 for(const b of api.budgets)for(const params of [1e8,1e10,10**12.3]){
  const x=visual.mapX(params),y=visual.mapY(api.tokensFor(b.compute,params));assert.ok(x>=52&&x<=432&&y>=16&&y<=214,`${params} ${y}`);
 }
 for(const b of api.budgets){const height=214-visual.mapY(api.tokensFor(b.compute,1e10));assert.ok(height>before);before=height;}
});
test('four times the budget: Kaplan 2.8× size and 1.5× text, Chinchilla twice both',()=>{
 assert.deepEqual(four.grow('kaplan').map(n=>n.toFixed(1)),['2.8','1.5']);assert.deepEqual(four.grow('chinchilla'),[2,2]);
 assert.ok(Math.abs(four.grow('kaplan')[0]*four.grow('kaplan')[1]-4)<1e-9);
});
