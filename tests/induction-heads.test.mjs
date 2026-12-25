import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {createRequire} from './helpers/component-require.mjs';
const real=createRequire(import.meta.url);
function load(path){const {outputText}=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,jsxImportSource:'preact'}});const exports={};new Function('require','exports',outputText)(id=>id==='./induction-net'?net:id==='./played'?load('../src/components/later/played.ts'):/\.css$|\/game\/|\/lib\/progress|\/Induction/.test(id)?{default:()=>null,markPlayed(){}}:real(id),exports);return exports;}
const net=load('../src/components/later/induction-net.ts'),game=load('../src/components/later/InductionHeads.tsx');
const near=(a,b,within=.03)=>assert.ok(Math.abs(a-b)<=within,`${a} is not near ${b}`);

test('attention is a causal softmax: every row sums to 1 and never looks ahead',()=>{
 for(const pattern of Object.values(net.run('bluebl').patterns))pattern.forEach((row,i)=>{
  near(row.reduce((a,b)=>a+b,0),1,1e-9);assert.ok(row.slice(i+1).every(w=>w===0));
 });
 near(net.run('mapsum').next.reduce((sum,{p})=>sum+p,0),1,1e-9);
});
test('the pair notes the letter before, matches it and copies what came next',()=>{
 const full=net.run('mapsum');
 assert.deepEqual(full.notes,[undefined,undefined,'m','a','p','s','u']);
 assert.deepEqual(net.looksAt(full,'previous'),[5]);
 assert.deepEqual(net.looksAt(full,'induction'),[2]);
 assert.deepEqual(net.looksAt(full,'same'),[1]);
 assert.equal(net.answer('mapsum'),'a');
 // Two earlier copies split the look evenly.
 assert.deepEqual(net.looksAt(net.run('cabcobc'),'induction'),[2,5]);near(net.run('cabcobc').patterns.induction[7][2],.5);
});
test('cutting the first head sends the second to the start marker, where it copies nothing',()=>{
 const cut=net.run('mapsum',['previous']);
 assert.deepEqual(net.looksAt(cut,'induction'),[0]);assert.ok(cut.notes.every(note=>note===undefined));
 assert.equal(cut.next[0].letter,'e');assert.equal(net.answer('mapsum',['induction']),'e');
 assert.deepEqual(net.needed('mapsum'),['previous','induction']);
});
test('presets work as cases, and other sequences explain why not',()=>{
 for(const text of game.presets)assert.ok(game.isCase(text),text);
 assert.ok(!game.isCase('world'));assert.match(game.whyNot('world'),/“d” has not come up before/);
 assert.ok(!game.isCase('thinkt'));assert.match(game.whyNot('thinkt'),/already say “h”/);
 assert.match(game.whyNot('cabcobc'),/splits/);assert.match(game.whyNot(''),/at least two/);
 assert.equal(game.clean('Ma p-5SUMMER',6),'mapsum');
});
test('each kind of call has one fixed truth, two of each',()=>{
 const changes=game.calls.map(kind=>kind.map(({text,cut})=>net.answer(text,[cut])!==net.answer(text)));
 assert.deepEqual(changes,[[false,false],[false,false],[true,true],[true,true]]);
});
test('it completes any made-up word of three or four different letters, except where habit would too',()=>{
 for(const word of game.madeUp)assert.ok(game.wordFits(word),word);
 assert.equal(game.promptFor('zorb'),'zorbzor');
 for(const word of ['xqj','wvkz','bdfg'])assert.equal(net.answer(game.promptFor(word)),word.at(-1),word);
 assert.ok(!game.wordFits('zz'));assert.ok(!game.wordFits('zozo'));assert.ok(!game.wordFits('zith'));
});
test('ten calls in all, and stars count the correct ones',()=>{
 assert.equal(game.MAX_SCORE,10);
 assert.deepEqual([10,9,8,7,5,4,0].map(game.headStars),[3,3,2,2,1,0,0]);
});
