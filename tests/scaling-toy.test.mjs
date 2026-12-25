import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {createRequire} from './helpers/component-require.mjs';
const real=createRequire(import.meta.url);
// Compiles the module and its own siblings; stylesheets, the game kit and progress are browser-only.
function load(path){const url=new URL(path,import.meta.url),{outputText}=ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,jsxImportSource:'preact'}});const exports={};
 new Function('require','exports',outputText)(id=>/\.css$|\/game\/|\/lib\/progress|i18n\/core/.test(id)?{default:()=>null,markPlayed(){}}:id.startsWith('.')&&!id.endsWith('/i18n/preact')?load(new URL(id+(/FourTimes|ExperimentVisual/.test(id)?'.tsx':'.ts'),url)):real(id),exports);return exports;}
const api=load('../src/components/later/scaling-game.ts');
test('the bets use Kaplan’s published fits, inside the range the paper measured',()=>{
 const [size,text]=api.bets;
 assert.ok(Math.abs(api.lossOf(size.law,1e9)-2.376)<.002);assert.ok(Math.abs(api.lossOf(text.law,2e10)-2.118)<.002);
 assert.ok(size.known[0]>=768&&size.target<=1.5e9);assert.ok(text.known[0]>=22e6&&text.target<=23e9);
 assert.equal(api.missBy(size,api.lossOf(size.law,size.target)),0);
});
test('the ruler only points at the answer when both axes multiply',()=>{
 const bet=api.bets[1],first=bet.known[0],last=bet.known.at(-1);
 const extend=(logX,logY)=>{const x=n=>api.place(n,first,bet.target,logX),y=l=>logY?Math.log(l):l,a=y(api.lossOf(bet.law,first)),b=y(api.lossOf(bet.law,last)),z=a+(b-a)*(1-x(first))/(x(last)-x(first));return logY?Math.exp(z):z;};
 assert.ok(api.missBy(bet,extend(true,true))<1e-9);
 for(const [x,y] of [[false,false],[true,false],[false,true]])assert.ok(api.missBy(bet,extend(x,y))>3,`${x} ${y}`);
});
test('the same nine models jump or climb depending only on the score',()=>{
 const smooth=api.curve('token',20),jump=api.curve('whole',20);
 assert.ok(!api.looksSudden(smooth));assert.ok(api.looksSudden(jump));
 smooth.forEach((p,i)=>assert.equal(jump[i],p**20));
 const working=Array.from({length:40},(_,i)=>i+1).filter(l=>api.looksSudden(api.curve('whole',l)));
 assert.deepEqual([working[0],working.at(-1)],[17,23]);
 assert.equal(api.rightOption,12);assert.ok(api.QUESTION.options.includes(12));
 assert.ok(!api.looksSudden(api.curve('token',5)));
});
test('the score counts three calls, one from the prediction and two from the questions',()=>{
 assert.deepEqual([[3,2],[3.1,2],[3,0],[9,0]].map(a=>api.rightCalls(...a)),[3,2,1,0]);
 assert.deepEqual([[3,2],[3,1],[8,2],[8,0],[9,1],[9,0]].map(a=>api.scalingStars(...a)),[3,2,2,1,1,0]);
});
