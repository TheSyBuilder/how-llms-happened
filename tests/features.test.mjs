import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const {outputText}=ts.transpileModule(readFileSync(new URL('../src/components/later/features-model.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}});
const m={};new Function('exports',outputText)(m);
const polar=list=>list.flatMap(([angle,size])=>[Math.cos(angle*Math.PI/180)*size,Math.sin(angle*Math.PI/180)*size]);
const out=[0,0],common=m.makeExamples(m.COMMON,3000),rare=m.makeExamples(m.RARE);
const two=polar([[0,1],[90,1],out,out,out]),pairs=polar([[0,1],[90,1],[180,1],[270,1],out]),five=polar([0,72,144,216,288].map(a=>[a,1.1]));
const loss=(arrows,examples)=>m.read(arrows,examples).loss;
const train=(first,density)=>{
 const seeds=Array.from({length:m.SEEDS},(_,k)=>m.newPacker(first+k,density));for(const seed of seeds)m.trainPacker(seed,m.STEPS);
 const readings=seeds.map(seed=>m.read(seed.values,density===m.RARE?rare:common)),best=readings.reduce((b,r,k)=>r.loss<readings[b].loss?k:b,0);
 return {seeds,readings,best,arrows:Array.from(seeds[best].values.slice(0,10))};
};
const packed=train(1,m.RARE);

test('the best packing changes with how rare the ideas are',()=>{
 assert.ok(loss(two,common)<loss(pairs,common)&&loss(two,common)<loss(five,common));
 assert.ok(loss(five,rare)<loss(pairs,rare)&&loss(pairs,rare)<loss(two,rare));
 assert.ok(Math.abs(loss(new Array(10).fill(0),rare)-m.lossOfNothing(rare))<1e-4);
 assert.deepEqual(m.read(two,common).readable.map(v=>v>.9),[true,true,false,false,false]);
});
test('training repeats exactly from a seed, however the steps are split up',()=>{
 const whole=m.newPacker(3,m.RARE),parts=m.newPacker(3,m.RARE);m.trainPacker(whole,200);for(let i=0;i<10;i++)m.trainPacker(parts,20);
 assert.deepEqual(whole.values,parts.values);
 const other=m.newPacker(4,m.RARE);m.trainPacker(other,200);assert.notDeepEqual(whole.values,other.values);
 m.trainPacker(whole,m.STEPS*2);assert.equal(whole.adam.step,m.STEPS);
});
test('training finds two arrows when ideas are common and five when they are rare, and some seeds get stuck',()=>{
 const crowded=train(1,m.COMMON);
 assert.ok(crowded.seeds.every(s=>m.shapeOf(s.values)==='two'));assert.deepEqual(m.keptIdeas(crowded.arrows),[0,1]);
 assert.equal(m.shapeOf(packed.arrows),'five');
 const stuck=packed.seeds.findIndex(s=>m.shapeOf(s.values)==='pairs');
 assert.ok(stuck>=0);assert.ok(packed.readings[stuck].loss>packed.readings[packed.best].loss*1.05);
 const best=packed.readings[packed.best].loss,points=arrows=>m.packPoints(loss(arrows,rare),best,m.keptIdeas(arrows).length);
 assert.equal(points(five),m.PACK);assert.ok(points(pairs)<=21);assert.equal(points(two),0);
 assert.equal(points(polar([20,50,80,110,140].map(a=>[a,.8]))),0,'the arrangement the game opens with earns nothing');
});
test('a packing that loses marks is told the reason that fits it',()=>{
 const fan=size=>polar([0,72,144,216,288].map(a=>[a,size])),fault=arrows=>m.packFault(arrows,packed.arrows,rare);
 assert.deepEqual(fault(fan(.8)),{kind:'short',even:true});assert.deepEqual(fault(fan(1.3)),{kind:'long',even:true});
 assert.deepEqual(fault(polar([[0,1],[50,1],[144,1],[216,1],[288,1]])),{kind:'spacing',pair:[0,1]});assert.deepEqual(fault(pairs),{kind:'missing',ideas:[4]});
});
test('calls at ten times pay for knowing, not for one answer to everything',()=>{
 assert.deepEqual([5,4,3,2,0].map(m.callPoints),[30,18,6,0,0]);
});
test('a pin scores for one idea only, once per idea, with about ten degrees to spare',()=>{
 const angles=[0,1,2,3,4].map(i=>m.degrees(packed.arrows[2*i],packed.arrows[2*i+1]));
 assert.equal(m.pinPoints(angles,packed.arrows),40);assert.equal(m.pinPoints(angles.map(a=>a+6),packed.arrows),40);
 assert.equal(m.pinPoints(Array(5).fill(angles[0]),packed.arrows),8);
 const sorted=[...angles].sort((a,b)=>a-b);assert.equal(m.pinPoints([(sorted[0]+sorted[1])/2],packed.arrows),0);
 for(const sign of [1,-1])assert.ok(m.numberShares(sign,packed.arrows).share.filter(v=>v>.03).length>=2);
});
// Every group of six seeds a visitor can reach by replaying a few times has to support what the page says.
test('for every start the game uses, training fans out all five and eight directions find them again',()=>{
 for(const first of [1,7,13,19]){
  const {arrows}=first===1?packed:train(first,m.RARE),many=m.newDictionary(first,8,arrows,m.RARE);m.trainDictionary(many,m.STEPS);
  assert.equal(m.shapeOf(arrows),'five');
  const entries=m.judge(many);assert.deepEqual(m.foundIdeas(entries),[0,1,2,3,4],`seeds from ${first}`);
  // Held at 10×, an idea and the arrows within a right angle of it are reported; the rest fall silent.
  const bias=m.read(arrows,rare).bias;
  for(const idea of m.foundIdeas(entries)){
   const entry=entries.findIndex(e=>e.verdict==='found'&&e.top===idea),topic=m.farthest(arrows,idea),h=[arrows[2*topic]*.7,arrows[2*topic+1]*.7];
   const after=m.readBack(arrows,bias,m.clamp(many,entry,h,10*m.strongest(many,entry,rare)));
   assert.equal(after.indexOf(Math.max(...after)),idea);assert.equal(after[topic],0);assert.equal(after.filter(v=>v>0).length,3);
   assert.ok(m.readBack(arrows,bias,h)[topic]>.5);
  }
 }
});
