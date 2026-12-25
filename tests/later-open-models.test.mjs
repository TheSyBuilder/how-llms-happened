import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {createRequire} from './helpers/component-require.mjs';
const real=createRequire(import.meta.url);
// Compiles the module and its own siblings; stylesheets, the game kit and progress are browser-only.
function load(path){const url=new URL(path,import.meta.url),{outputText}=ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,jsxImportSource:'preact'}});const exports={};
 new Function('require','exports',outputText)(id=>/\.css$|\/game\/|\/lib\/progress|i18n\/core/.test(id)?{default:()=>null,markPlayed(){}}:id.startsWith('.')&&!id.endsWith('/i18n/preact')?load(new URL(id+(/FourTimes|ExperimentVisual/.test(id)?'.tsx':'.ts'),url)):real(id),exports);return exports;}
const api=load('../src/components/later/squeeze.ts'),{parseVectors}=load('../src/components/early/parse-vectors.ts');
const file=name=>readFileSync(new URL(`../public/data/${name}`,import.meta.url)),bin=file('early-vectors.bin');
const data=parseVectors(JSON.parse(file('early-vectors.json')),bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length));
const units=Object.fromEntries(api.bitChoices.map(b=>[b,api.unit(api.squeeze(data.vectors,b),data.dim)]));
test('fewer bits leave fewer different values and a smaller file',()=>{
 for(const b of [4,2,1]){assert.equal(new Set(api.squeeze(data.vectors,b)).size,2**b);assert.equal(api.histogram(api.squeeze(data.vectors,b)).reduce((a,n)=>a+n,0),250300);}
 assert.deepEqual([...api.squeeze(data.vectors,8)],[...data.vectors]);assert.deepEqual([8,4,2,1].map(b=>Math.round(api.kilobytes(250300,b))),[250,125,63,31]);
});
test('each job breaks at a different size, clear of the pass mark',()=>{
 const best={pairs:4,odd:1,closest:8};
 for(const [job,bits] of Object.entries(best)){
  const marks=Object.fromEntries(api.bitChoices.map(b=>[b,api.grade(job,data,units[b],units[8]).right]));
  assert.equal(api.smallest(marks),bits,`${job} ${JSON.stringify(marks)}`);
  assert.ok(marks[bits]/marks[8]>api.KEEP+.03);if(bits<8&&bits>1)assert.ok(marks[bits/2]/marks[8]<api.KEEP-.03);
 }
 assert.deepEqual(['pairs','odd','closest'].map(j=>api.grade(j,data,units[8],units[8]).asked),[110,1050,101]);
});
test('the six sample questions pass and fail at the same sizes as the whole job',()=>{
 for(const job of ['pairs','odd','closest']){
  const list=api.jobQuestions(job,data,units[8]),six=api.sampleOf(job,list);assert.equal(new Set(six).size,api.SAMPLE);
  const whole=b=>api.grade(job,data,units[b],units[8]).right,sample=b=>six.filter(q=>api.reply(job,data.dim,units[b],q.ask)===q.right).length;
  for(const b of api.bitChoices)assert.equal(api.answers(sample(b),sample(8)),api.answers(whole(b),whole(8)),`${job} at ${b}`);
 }
});
test('every word the game shows or asks about is in the vector list',()=>{
 for(const word of api.oddQuestions().flat())assert.ok(data.index.has(word),word);
 assert.deepEqual(api.oddQuestions()[0],['cat','wolf','tiger','fruit']);
});
test('the biggest model that fits at 4 bits, after a quarter of memory is kept back',()=>{
 assert.equal(api.weightGB(14.8,4),7.4);assert.equal(api.usableGB(16),12);assert.equal(api.usableGB(4),2);
 assert.deepEqual(api.openModels.map(m=>m.params),api.openModels.map(m=>m.params).sort((a,b)=>a-b));
 assert.deepEqual(api.presets.map(g=>api.biggestFit(g).name),['Qwen3 8B','Qwen3 14B','Gemma 4 31B','Gemma 4 31B','Llama 3.3 70B','gpt-oss-120b']);
 assert.deepEqual([[3,2],[3,3],[2,9],[1,1],[0,1]].map(a=>api.openStars(...a)),[3,2,2,1,0]);
});
