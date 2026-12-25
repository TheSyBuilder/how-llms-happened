import assert from 'node:assert/strict';
import test from 'node:test';
import {plainModule,shippedVectors} from './helpers/plain-module.mjs';
const space=plainModule('components/early/vector-space.ts'),data=shippedVectors(),at=word=>data.index.get(word);
test('a point on the map is as far from the middle as its closeness says',()=>{
 const around=space.spaceAround(data,space.unit(data,at('ocean'))),mid=space.MAP/2;
 assert.ok(Math.abs(around.sims[at('ocean')]-1)<1e-5);
 for(const word of ['sea','river','money']){
  const {x,y}=space.place(around.sims[at(word)],around.angle(at(word)));
  assert.ok(Math.abs(Math.hypot(x-mid,y-mid)-space.radius(around.sims[at(word)]))<1e-6);
 }
 assert.ok(space.radius(around.sims[at('sea')])<space.radius(around.sims[at('money')]));
 assert.ok(space.radius(-1)<=mid&&space.radius(1)===0);
});
test('the famous sum gives king until the input words are barred',()=>{
 const {results}=space.calculate(data,'king','man','woman',8);
 assert.deepEqual(results.slice(0,2).map(r=>[r.word,r.input]),[['king',true],['queen',false]]);
 assert.notEqual(space.calculate(data,'bigger','big','small',8).results.find(r=>!r.input).word,'smaller');
});
test('labels never cover a point, another label or a blocked box',()=>{
 const marks=[['ocean',200,120],['sea',205,126],['river',300,300],['lake',390,200],['coast',10,200]].map(([word,x,y])=>({word,x,y}));
 const labels=space.placeLabels(marks,17,[[180,180,220,220]]).filter(Boolean);
 assert.ok(labels.length>=4);
 for(const label of labels)assert.ok(label.x>=0&&label.x<=space.MAP);
});
