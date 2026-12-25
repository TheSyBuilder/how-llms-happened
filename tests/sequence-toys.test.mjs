import assert from 'node:assert/strict';
import test from 'node:test';
import * as graves from '../src/components/sequence/letters.ts';
import * as note from '../src/components/sequence/note.ts';
import * as attention from '../src/components/sequence/alignments.ts';
import * as pen from '../src/components/sequence/pen.ts';
const sum=values=>values.reduce((a,b)=>a+b,0);
const entropy=items=>-sum(items.map(([,p])=>p>0?p*Math.log(p):0));

test('training counts the user text and the next-character distribution is normalized and positive',()=>{
  const model=graves.trainCharModel(graves.sampleText);
  assert.equal(model.chars,graves.sampleText.length);
  assert.ok(model.vocab.has('coffee')&&model.vocab.has('keyboard'));
  const next=graves.nextDistribution(model,'the ca');
  assert.ok(Math.abs(sum(next.map(([,p])=>p))-1)<1e-9);
  assert.ok(next.every(([,p])=>p>0));
  assert.equal(next.sort((a,b)=>b[1]-a[1])[0][0],'t');
  const unseen=graves.nextDistribution(model,'qqqq');
  assert.ok(Math.abs(sum(unseen.map(([,p])=>p))-1)<1e-9);
  assert.equal(graves.trainCharModel('x'.repeat(graves.maxChars+50)).chars,graves.maxChars);
});
test('temperature spreads probability without changing which characters are possible',()=>{
  const model=graves.trainCharModel(graves.sampleText);
  const base=graves.nextDistribution(model,'the ');
  const low=graves.withTemperature(base,.3),high=graves.withTemperature(base,2);
  assert.ok(entropy(high)>entropy(low));
  assert.equal(low.length,high.length);
  for(const d of [low,high])assert.ok(Math.abs(sum(d.map(([,p])=>p))-1)<1e-9);
});
test('generated lines are repeatable for a seed, start with one of your words and feed choices back in',()=>{
  const model=graves.trainCharModel(graves.sampleText);
  const a=graves.generateLine(model,1,7),b=graves.generateLine(model,1,7);
  assert.equal(a,b);
  assert.ok(model.starts.includes(graves.wordsOf(a)[0]));
  assert.ok(a.length<=graves.maxLineChars);
  // Low temperature copies real words far more often than a hot sampler.
  const realShare=t=>{let ok=0;for(let s=1;s<=120;s++)if(graves.checkLine(model,graves.generateLine(model,t,s*7919)).allReal)ok++;return ok;};
  assert.ok(realShare(.4)>realShare(1.8)+40);
});
test('a line scores only when every word is real and long enough, and hotter lines earn more stars',()=>{
  const model=graves.trainCharModel(graves.sampleText);
  const real=graves.checkLine(model,'The cat sat on my desk again.');
  assert.equal(real.allReal,true);assert.equal(real.count,7);
  const fake=graves.checkLine(model,'The cat zorbled on my desk again.');
  assert.deepEqual(fake.invented,['zorbled']);
  assert.equal(graves.lineStars(7,1.5,false),0);
  assert.equal(graves.lineStars(5,1.5,true),0);
  assert.equal(graves.lineStars(6,.8,true),1);
  // Leaving the slider where it starts, or turning it down, earns nothing.
  assert.equal(graves.lineStars(12,graves.startTemperature,true),0);assert.ok(graves.startTemperature<graves.braveFrom);
  assert.equal(graves.lineStars(6,1,true),2);
  assert.equal(graves.lineStars(7,1.4,true),2);
  assert.equal(graves.lineStars(8,1.1,true),2);
  assert.equal(graves.lineStars(8,1.2,true),3);
  const best=graves.bestAttempt([{line:'a',temperature:.5,count:9,invented:[],stars:1},{line:'b',temperature:1.3,count:8,invented:[],stars:3},{line:'c',temperature:2,count:12,invented:['x'],stars:0}]);
  assert.equal(best.line,'b');
  assert.equal(graves.quote('x'.repeat(200)).length,90);
});
test('one letter at a time: the pick follows the bars, joins the line, and ends it at a full stop',()=>{
  assert.equal(graves.pickLetter([['a',.7],['b',.3]],.69),'a');
  assert.equal(graves.pickLetter([['a',.7],['b',.3]],.71),'b');
  assert.deepEqual(graves.feedBack('the ca','t'),{line:'the cat',ended:false});
  assert.deepEqual(graves.feedBack('the cat','.'),{line:'the cat.',ended:true});
  assert.deepEqual(graves.feedBack('the cat','\n'),{line:'the cat',ended:true});
});
test('the four-letter counter gives a closing bracket the same chance whether or not one is open',()=>{
  const model=graves.trainCharModel(graves.bracketText),{open,plain}=graves.bracketLines;
  assert.ok(open.includes('(')&&!plain.includes('('));
  assert.equal(open.slice(-graves.order),plain.slice(-graves.order));
  assert.equal(graves.closingChance(model,open),graves.closingChance(model,plain));
  assert.ok(graves.closingChance(model,open)>.2);
});
test('the note never grows, and the same packing blurs as sentences get longer',()=>{
  const all=note.sentences.map(sentence=>note.factsOf(sentence).map((_,i)=>i));
  const kept=note.sentences.map((sentence,i)=>note.scoreBack(note.readNote(sentence,all[i])).arrived);
  assert.deepEqual(note.sentences.map(sentence=>note.factsOf(sentence).length),[4,7,16]);
  assert.equal(note.factTotal,27);
  note.sentences.forEach((sentence,i)=>{
    assert.equal(note.writeNote(sentence,all[i]).length,note.noteSize);
    assert.equal(note.sentenceText(sentence).split(' ').length,sentence.words);
  });
  assert.deepEqual(kept,[4,5,10]);
});
test('leaving out what the reader can guess keeps more words, and left-out surprises are missing',()=>{
  const without=(sentence,words)=>note.factsOf(sentence).flatMap((fact,i)=>words.includes(fact.word)?[]:[i]);
  const long=note.sentences[2],packed=without(long,['morning','letters','brown','mail carrier','cold']);
  assert.equal(note.scoreBack(note.readNote(long,packed)).arrived,12);
  const cat=note.sentences[1],back=note.readNote(cat,without(cat,['two','swims']));
  assert.deepEqual([back[4].word,back[4].from],[undefined,'nothing']);
  assert.deepEqual([back[2].word,back[2].from,back[2].right],['sleeps','habit',false]);
});
test('packing every word, or nothing, earns no stars, and trusting the reader earns them',()=>{
  const play=(...left)=>sum(note.sentences.map((sentence,i)=>note.scoreBack(note.readNote(sentence,note.factsOf(sentence).flatMap((fact,at)=>left[i]===null||left[i].includes(fact.word)?[]:[at]))).points));
  const cat=note.sentences[1];
  assert.deepEqual(note.scoreBack(note.readNote(cat,[0,1,2,4,6])),{arrived:7,wrong:0,points:7});
  assert.deepEqual(note.scoreBack(note.readNote(cat,[0,1,2,3,4,5,6])),{arrived:5,wrong:2,points:3});
  assert.equal(play([],[],[]),11);assert.equal(note.noteStars(11),0);
  assert.equal(note.noteStars(play(null,null,null)),0);
  assert.equal(note.noteStars(play([],['lake','ducks'],['morning','brown','mail carrier','letters'])),3);
  assert.ok(note.noteStars(play(['runs'],['cat','ducks'],['brown','mail carrier','letters']))>=1);
  assert.deepEqual([20,19,17,16,14,13].map(note.noteStars),[3,2,2,1,1,0]);
});
test('a result with no stars names what the player did',()=>{
  const facts=note.sentences.map(note.factsOf),pack=keep=>facts.map(list=>list.flatMap((fact,i)=>keep(fact,i)?[i]:[]));
  assert.equal(note.packFault(pack((_,i)=>i===0)),'few');
  assert.equal(note.packFault(pack(()=>true)),'many');
  assert.equal(note.packFault(pack(fact=>fact.habit?.word===fact.word)),'wrong');
});
test('weights read from Figure 3 are shaped like its sentences and each row nearly sums to one',()=>{
  for(const item of attention.alignments){
    assert.equal(item.weights.length,item.fr.length);assert.equal(item.gloss.length,item.fr.length);
    for(const row of item.weights){assert.equal(row.length,item.en.length);assert.ok(sum(row)>.94&&sum(row)<1.05);}
  }
  const [area]=attention.alignments,looks=area.weights.slice(3,7).map((_,i)=>area.en[attention.heaviest(area,i+3)[0].i]);
  assert.deepEqual(looks,['the','Area','Economic','European']);
});
test('guessing straight ahead earns no stars; the heaviest word every time earns three',()=>{
  let best=0,ahead=0;
  for(const item of attention.alignments)for(let row=item.from;row<item.to;row++){best+=Math.max(...item.weights[row]);ahead+=item.weights[row][row]??0;}
  assert.equal(attention.steps,8);
  for(const item of attention.alignments)for(let row=item.from;row<item.to;row++)assert.ok(item.notes[row],`${item.fr[row]} has a reason`);
  assert.equal(attention.lookStars(best),3);assert.equal(attention.lookStars(ahead),0);
  assert.equal(attention.share(best,attention.steps),attention.bestShare);
});
test('the pen window follows the text and only moves forward',()=>{
  let previous=0;
  for(let i=0;i<=100;i++){
    const {index}=pen.penAt(i/100),look=pen.windowAt(i/100);
    assert.ok(index>=previous);previous=index;
    assert.ok(look[index]>=Math.max(...look)-1e-9);
  }
  assert.equal(previous,pen.penText.length-1);
});
