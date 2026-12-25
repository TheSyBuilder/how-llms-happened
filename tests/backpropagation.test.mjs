import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const {outputText}=ts.transpileModule(readFileSync(new URL('../src/components/early/backprop-game.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}});
const game={};new Function('exports',outputText)(game);
const {SIZE,ROWS,START,TOP,TOP_BIAS,BOTTOM,BOTTOM_BIAS,TOP_OUT,BOTTOM_OUT,OUT_BIAS,PATIENCE,STUCK_SEED,rows,isMirror,forward,measure,gradient,rowGradient,seeded,randomNet,startRun,sweep,train,learned,flatFor,pairs,ratio,isDoubling,blameRounds,roundNet,wayDown,blamePoints,blameStars,handStory,MAX_POINTS}=game;
const from=seed=>startRun(randomNet(seeded(seed)));
const near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<=by,`${what??''} ${a} != ${b}`);

test('the task is the paper’s: 64 rows of six lights, 8 of them mirrors, and 17 numbers from −0.3 to 0.3',()=>{
 assert.equal(rows.length,64);assert.equal(new Set(rows.map(String)).size,64);
 assert.equal(rows.filter(isMirror).length,8);
 for(const row of rows)assert.equal(isMirror(row),String(row)===String([...row].reverse()));
 const net=randomNet(seeded(1));assert.equal(net.length,17);
 for(let seed=1;seed<200;seed++)assert.ok(randomNet(seeded(seed)).every(w=>Math.abs(w)<=START));
});
test('the weights printed in Figure 1 classify all 64 rows',()=>{
 const net=new Array(SIZE).fill(0);
 [14.2,-3.6,7.2,-7.2,3.6,-14.2].forEach((w,i)=>net[TOP+i]=w);[-14.2,3.6,-7.1,7.1,-3.6,14.2].forEach((w,i)=>net[BOTTOM+i]=w);
 net[TOP_BIAS]=net[BOTTOM_BIAS]=-1.1;net[TOP_OUT]=net[BOTTOM_OUT]=-8.8;net[OUT_BIAS]=6.4;
 const report=measure(net);assert.equal(report.right,ROWS);near(report.error,.35,.005);assert.ok(isDoubling(net));
});
test('gradients match finite differences, for one row and for all 64, at small and at trained weights',()=>{
 const h=1e-5,rowError=(net,row)=>(forward(net,row).out-(isMirror(row)?1:0))**2/2;
 for(const net of [randomNet(seeded(4)),...blameRounds.map(roundNet),train(from(7),PATIENCE).net]){
  const slope=(error,i)=>{const up=[...net],down=[...net];up[i]+=h;down[i]-=h;return (error(up)-error(down))/(2*h);};
  const all=gradient(net);
  for(let i=0;i<SIZE;i++)near(all[i],slope(n=>measure(n).error,i),1e-7,`all rows, weight ${i}`);
  for(const row of rows.filter((_,i)=>i%5===0)){
   const one=rowGradient(net,row);
   for(let i=0;i<SIZE;i++)near(one[i],slope(n=>rowError(n,row),i),1e-8,`row ${row}, weight ${i}`);
  }
 }
});
test('a sweep is equation (9) with the paper’s settings',()=>{
 const run=from(4);let speed=new Array(SIZE).fill(0);
 for(let n=0;n<3;n++){
  const before=[...run.net],grad=gradient(before);speed=speed.map((v,i)=>-.1*grad[i]+.9*v);sweep(run);
  run.net.forEach((w,i)=>near(w,before[i]+speed[i],1e-12));
 }
 assert.equal(run.sweeps,3);assert.equal(run.errors.length,4);near(run.report.error,measure(run.net).error,1e-12);
});
test('a seeded start learns all 64 rows and finds the pattern the paper reported',()=>{
 const run=train(from(7),PATIENCE);
 assert.ok(learned(run));assert.equal(measure(run.net).right,64);assert.ok(run.sweeps>500&&run.sweeps<1500,`${run.sweeps}`);
 for(const row of rows)assert.equal(forward(run.net,row).out>.5,isMirror(row));
 for(const unit of [TOP,BOTTOM])for(const [a,b] of pairs(run.net,unit)){assert.ok(a*b<0);near(Math.abs(a),Math.abs(b),.1);}
 pairs(run.net,TOP).forEach(([a],i)=>assert.ok(a*pairs(run.net,BOTTOM)[i][0]<0,'the two units mirror each other'));
 assert.ok(isDoubling(run.net),ratio(run.net).join());
 assert.ok(!isDoubling(train(from(1),PATIENCE).net),'other starts find another set of sizes');
});
test('a seeded start gets stuck saying no to every row, and stays there past 5,000 sweeps',()=>{
 const run=train(from(STUCK_SEED),PATIENCE);
 assert.equal(run.sweeps,PATIENCE);assert.ok(!learned(run));
 assert.deepEqual([run.report.right,run.report.mirrors],[56,0]);near(run.report.error,4,.02);assert.ok(flatFor(run)>4000);
 assert.ok(rows.every(row=>forward(run.net,row).out<.5));
});
test('the success rate quoted on the page is the one this code produces',()=>{
 const runs=Array.from({length:1000},(_,i)=>train(from(i+1),PATIENCE)),done=runs.filter(learned),rest=runs.filter(run=>!learned(run));
 const sweeps=done.map(run=>run.sweeps).sort((a,b)=>a-b),doubling=done.filter(run=>isDoubling(run.net));
 assert.equal(done.length,643);assert.equal(sweeps[321],1468);
 assert.equal(rest.filter(run=>run.report.right===56&&run.report.mirrors===0).length,352);
 assert.equal(doubling.length,471);
 for(const run of done)if(!doubling.includes(run)){const [,middle,large]=ratio(run.net);near(middle,1.6,.1);near(large,2.1,.1);}
 const page=readFileSync(new URL('../src/lib/early-stories.ts',import.meta.url),'utf8');
 for(const claim of ['643 learned the job within 5,000 sweeps, with a median of 1,468','352 were still saying no','471 of the 643'])assert.ok(page.includes(claim),claim);
});
test('each blame puzzle is a real mistake with one clear culprit and at least one blameless pick',()=>{
 for(const round of blameRounds){
  const net=roundNet(round),grad=rowGradient(net,round.row),{out}=forward(net,round.row);
  assert.notEqual(out>.5,isMirror(round.row));
  const sizes=round.picks.map(i=>Math.abs(grad[i])).sort((a,b)=>b-a);
  assert.equal(new Set(round.picks).size,4);assert.ok(sizes[0]>1.9*sizes[1],sizes.join());assert.equal(sizes[3],0);
  for(let i=0;i<6;i++)if(!round.row[i]){assert.equal(grad[TOP+i],0);assert.equal(grad[BOTTOM+i],0);}
  // Moving the culprit the right way does lower this row's error.
  const most=round.picks.find(i=>Math.abs(grad[i])===sizes[0]),moved=[...net];moved[most]+=.01*wayDown(grad[most]);
  const target=isMirror(round.row)?1:0;assert.ok(Math.abs(forward(moved,round.row).out-target)<Math.abs(out-target));
 }
});
test('blame scoring: two for the culprit, one for a share, one for the way, nothing for a dark light',()=>{
 const grad=new Array(SIZE).fill(0);grad[0]=.4;grad[1]=-.1;grad[2]=-.05;const picks=[0,1,2,3];
 assert.equal(blamePoints(grad,picks,0,-1),3);assert.equal(blamePoints(grad,picks,0,1),2);
 assert.equal(blamePoints(grad,picks,1,1),2);assert.equal(blamePoints(grad,picks,1,-1),1);
 assert.equal(blamePoints(grad,picks,3,1),0);assert.equal(blamePoints(grad,picks,3,-1),0);
 const perfect=blameRounds.map(round=>{const g=rowGradient(roundNet(round),round.row);return Math.max(...round.picks.flatMap(i=>[1,-1].map(way=>blamePoints(g,round.picks,i,way))));});
 assert.equal(perfect.reduce((a,b)=>a+b,0),MAX_POINTS);
 assert.deepEqual([9,8,7,6,5,4,3,0].map(blameStars),[3,3,2,1,0,0,0,0]);
});
test('the story of the first act fits what the player did to the error',()=>{
 const start=measure(randomNet(seeded(123))).error;
 assert.equal(handStory({start,lowest:Infinity,moves:0}),'still');
 assert.equal(handStory({start,lowest:start+4,moves:3}),'worse');
 assert.equal(handStory({start,lowest:start-.001,moves:1}),'worse','a drop too small to show is not a drop');
 assert.equal(handStory({start,lowest:4,moves:2}),'better');
});
