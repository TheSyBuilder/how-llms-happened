import assert from 'node:assert/strict';
import test from 'node:test';
import * as api from '../src/components/later/dpo-model.ts';
const plain=api.dataset([1,1,1]),end=(d,beta)=>api.train(d,beta).at(-1),share=(d,beta)=>api.policy(end(d,beta))[d.chosen];
test('the frozen copy is the model at zero, and its probabilities add up',()=>{
 assert.ok(Math.abs(api.reference.reduce((a,b)=>a+b)-1)<1e-12);
 api.policy(0).forEach((p,i)=>assert.ok(Math.abs(p-api.reference[i])<1e-12));
 assert.equal(api.gap(0,1,3),0);
});
test('the step uses the true slope of the paper’s loss',()=>{
 for(const beta of api.BETAS)for(const t of [-2,-.3,0,1]){
  const h=1e-5,numeric=(api.loss(t+h,plain,beta)-api.loss(t-h,plain,beta))/(2*h);
  assert.ok(Math.abs(numeric-api.slope(t,plain,beta))<1e-5,`β ${beta}, t ${t}`);
 }
});
test('the gap always widens and settles at log-odds of the labels divided by β',()=>{
 for(const beta of api.BETAS){
  const gaps=api.train(plain,beta).map(t=>api.gap(t,plain.chosen,plain.rejected));
  gaps.slice(1).forEach((g,i)=>assert.ok(g>=gaps[i]-1e-9));
  assert.ok(Math.abs(gaps.at(-1)-Math.log(9)/beta)<.02/beta);
 }
});
test('a weak pull lets the chosen answer fall while the gap grows; a middling pull raises it most',()=>{
 assert.ok(share(plain,.1)<.01);assert.equal(api.favourite(end(plain,.1)),0);
 assert.ok(share(plain,.5)>.5&&share(plain,1)>.45);assert.equal(api.favourite(end(plain,1)),1);
 assert.equal(api.favourite(end(plain,5)),2);
 const pirate=api.dataset([3,3,3]);assert.ok(Math.abs(share(pirate,1)-share(plain,1))<1e-9);assert.equal(api.favourite(end(pirate,.1)),4);
});
test('every mix of labels leaves a setting worth three stars',()=>{
 for(let m=0;m<8;m++){const d=api.dataset([0,1,2].map(i=>m>>i&1?1:3));assert.ok(api.BETAS.some(b=>share(d,b)>=.45));assert.ok(d.share>.5);}
 assert.deepEqual([api.dpoStars(.5,true),api.dpoStars(.5,false),api.dpoStars(.38,true),api.dpoStars(.1,true)],[3,2,1,0]);
});
