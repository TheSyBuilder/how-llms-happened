import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source=name=>readFileSync(new URL(`../src/lib/${name}.ts`,import.meta.url),'utf8');
function load(name){
 const {outputText}=ts.transpileModule(source(name),{compilerOptions:{module:ts.ModuleKind.CommonJS}});
 const api={};new Function('require','exports',outputText)(id=>load(id.replace(/^\.\//,'')),api);return api;
}
const {chapterMeta}=load('chapter-meta');
const {threads,links,stops,parentsOf,childrenOf}=load('lineage');
const slugs=chapterMeta.map(meta=>meta.slug),at=slug=>slugs.indexOf(slug);
// One plain sentence: a capital or a digit first, a full stop last, and no second sentence in between.
const sentence=/^[A-Z0-9](?:(?![.!?] ).)*[.]$/u;

test('lineage.ts is safe for the client: it imports nothing beyond chapter-meta',()=>{
 for(const [,id] of source('lineage').matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g))assert.equal(id,'./chapter-meta');
});

test('the seven threads keep their ids, labels and questions',()=>{
 assert.deepEqual(threads.map(({id,label,question})=>[id,label,question]),[
  ['predict','Predict','What comes next?'],
  ['meaning','Meaning','How can numbers stand for words?'],
  ['memory','Memory','How long can it remember?'],
  ['attention','Attention','Where should it look?'],
  ['scale','Scale','What happens when it gets bigger?'],
  ['people','People','How does it learn what we want?'],
  ['inside','Inside','What is it doing in there?'],
 ]);
});

test('every chapter has exactly one stop, in chapter order',()=>{
 assert.deepEqual(stops.map(stop=>stop.slug),slugs);
});

test('every stop sits on known threads, each named once',()=>{
 const known=new Set(threads.map(thread=>thread.id));
 for(const stop of stops){
  assert.ok(stop.threads.length>0,`${stop.slug}: no thread`);
  assert.equal(new Set(stop.threads).size,stop.threads.length,`${stop.slug}: repeated thread`);
  for(const thread of stop.threads)assert.ok(known.has(thread),`${stop.slug}: unknown thread ${thread}`);
 }
});

test('every link joins two chapters, points forward in time and appears once',()=>{
 for(const {from,to,kind} of links){
  assert.ok(at(from)>=0&&at(to)>=0,`${from} → ${to}: unknown chapter`);
  assert.ok(at(from)<at(to),`${from} → ${to}: points backward`);
  assert.ok(kind==='built-on'||kind==='echo',`${from} → ${to}: unknown kind ${kind}`);
 }
 assert.equal(new Set(links.map(link=>`${link.from}>${link.to}`)).size,links.length,'duplicate link');
});

test('every stop but the first has a parent, and every stop but the last has a child',()=>{
 for(const slug of slugs.slice(1))assert.ok(parentsOf(slug).length>0,`${slug}: no parent`);
 for(const slug of slugs.slice(0,-1))assert.ok(childrenOf(slug).length>0,`${slug}: no child`);
 assert.deepEqual(parentsOf(slugs[0]),[]);
 assert.deepEqual(childrenOf(slugs.at(-1)),[]);
});

test('parentsOf and childrenOf return exactly the matching links',()=>{
 for(const slug of slugs){
  assert.deepEqual(parentsOf(slug),links.filter(link=>link.to===slug));
  assert.deepEqual(childrenOf(slug),links.filter(link=>link.from===slug));
 }
});

test('a short map name has at most 14 characters',()=>{
 for(const {slug,short} of stops)if(short!==undefined)assert.ok(short.length>0&&short.length<=14,`${slug}: ${short}`);
});

test('gave and leaves are one plain sentence within the length limits',()=>{
 for(const {from,to,gave} of links){
  assert.match(gave,sentence,`${from} → ${to}: ${gave}`);
  assert.ok(gave.length<=90,`${from} → ${to}: gave is ${gave.length} characters`);
 }
 for(const {slug,leaves} of stops){
  assert.match(leaves,sentence,`${slug}: ${leaves}`);
  assert.ok(leaves.length<=120,`${slug}: leaves is ${leaves.length} characters`);
 }
});

test('a chapter named as taking up the open problem comes later, and is not just the next one',()=>{
 for(const {slug,answer} of stops)if(answer!==undefined)assert.ok(at(answer)>at(slug)+1,`${slug}: ${answer}`);
});

// Evidence. A corpus relationship between two chapters' papers is enough. Any other built-on link was checked
// against the later paper's own references and is listed here with the entry that supports it; adding a
// built-on link without either fails this test.
const references={
 'backpropagation>elman':'Elman 1990 trains with back propagation of error, citing Rumelhart, Hinton & Williams 1986 (the PDP chapter)',
 'backpropagation>lstm':'Hochreiter & Schmidhuber 1997, sections 3–4 and appendix A.1: truncated back-propagation through time',
 'backpropagation>neural-language-model':'Bengio et al. 2003, section 3: back-propagates through the hidden layer weights and word features',
 'backpropagation>rnn-language-model':'Mikolov et al. 2010, section 2: trained with the standard backpropagation algorithm',
 'backpropagation>word-vectors':'Mikolov et al. 2013, reference 26: Rumelhart, Hinton & Williams 1986',
 'backpropagation>sequence-to-sequence':'Sutskever et al. 2014, reference 28: Rumelhart, Hinton & Williams 1986',
 'zero-counts>neural-language-model':'Bengio et al. 2003 cites Katz 1987',
 'neural-language-model>word-vectors':'Mikolov et al. 2013, reference 1: Bengio et al. 2003',
 'attention>tokens':'Sennrich et al. 2016 cites Bahdanau et al. 2015',
 'graves>transformer':'Vaswani et al. 2017, reference 10: Graves 2013',
 'attention>transformer':'Vaswani et al. 2017, reference 2: Bahdanau et al. 2014',
 'tokens>transformer':'Vaswani et al. 2017, reference 31: Sennrich et al. 2015',
 'gpt-2>scaling-laws':'Kaplan et al. 2020 cites Radford et al. 2019',
 'gpt-3>chain-of-thought':'Wei et al. 2022 cites Brown et al. 2020',
 'gpt-3>induction-heads':'Olsson et al. 2022 cites Brown et al. 2020',
 'attention>induction-heads':'Olsson et al. 2022 cites Bahdanau et al. 2014',
 'transformer>induction-heads':'Elhage et al. 2021, covered in the chapter, cites Vaswani et al. 2017',
 'retrieval>tools-and-agents':'ReAct cites Lewis et al. 2020; Toolformer cites Guu et al. 2020',
 'chain-of-thought>tools-and-agents':'ReAct cites Wei et al. 2022',
 'transformer>clip':'Radford et al. 2021 cites Vaswani et al. 2017 for the text encoder',
 'human-feedback>chatgpt':'the ChatGPT launch post names InstructGPT as its sibling model',
 'gpt-3>gpt-4':'GPT-4 report, reference 1: Brown et al. 2020',
 'chatgpt>gpt-4':'GPT-4 report, reference 64: Introducing ChatGPT',
 'chain-of-thought>reasoning':'DeepSeek-R1 v2 cites Wei et al. 2022',
 'dpo>reasoning':'DeepSeek-R1 v2 cites Rafailov et al. 2023',
 'induction-heads>features':'Toy Models of Superposition cites Olsson et al. 2022; Towards Monosemanticity cites Elhage et al. 2021',
 'transformer>now':'DeepSeek-V4, FlashAttention and Mamba cite Vaswani et al. 2017',
};
test('every built-on link has evidence, and no listed evidence is left unused',()=>{
 const corpus=JSON.parse(readFileSync(new URL('../data/corpus.json',import.meta.url),'utf8'));
 const papers={},entry=/^  \[\n    "([\w-]+)",\n    "[^\n]*",\n    "([^"]+)",\n    \[([^\]]*)\]/gm;
 for(const [,slug,anchor,related] of source('chapters').matchAll(entry))papers[slug]=[anchor,...[...related.matchAll(/"([^"]+)"/g)].map(match=>match[1])];
 assert.deepEqual(Object.keys(papers).sort(),[...slugs].sort(),'chapters.ts entries');
 const covers=(slug,work)=>papers[slug].some(prefix=>work.startsWith(prefix));
 const unused=new Set(Object.keys(references));
 for(const {from,to,kind} of links){
  if(kind!=='built-on')continue;
  const key=`${from}>${to}`;unused.delete(key);
  const documented=corpus.relationships.some(edge=>edge.evidenceClass==='documented-influence'&&covers(from,edge.from.id)&&covers(to,edge.to.id));
  assert.ok(documented||references[key],`${key}: no corpus relationship and no listed reference`);
 }
 assert.deepEqual([...unused],[]);
});
