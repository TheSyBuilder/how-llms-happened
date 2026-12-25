import assert from 'node:assert/strict';
import test from 'node:test';
import {plainModule} from './helpers/plain-module.mjs';
const fresh=()=>plainModule('lib/my-sentence.ts');
const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};};
test('a sentence is kept as short plain text and can be forgotten',()=>{
 globalThis.localStorage=store();
 const my=fresh();
 assert.deepEqual(my.getSentence(),{text:my.DEFAULT_SENTENCE,mine:false});
 assert.equal(my.saveSentence('  My   dog\n likes cheese ').text,'My dog likes cheese');
 assert.deepEqual(fresh().getSentence(),{text:'My dog likes cheese',mine:true});
 my.forgetSentence();assert.equal(my.getSentence().mine,false);
 assert.ok(my.sentenceWords(my.saveSentence('one two three four five six seven eight nine ten eleven twelve').text).length<=my.MAX_WORDS);
 assert.ok(my.saveSentence('x'.repeat(500)).text.length<=my.MAX_CHARS);
 assert.equal(my.saveSentence('  ?! '),undefined);
});
test('the sentence still works for this visit when storage is blocked',()=>{
 const no=()=>{throw new Error('blocked');};globalThis.localStorage={getItem:no,setItem:no,removeItem:no};
 const my=fresh(),saved=my.saveSentence('My dog likes cheese');
 assert.equal(saved.kept,false);assert.equal(my.getSentence().text,'My dog likes cheese');
});
test('a stored value that is not a sentence falls back to the default',()=>{
 globalThis.localStorage={...store(),getItem:()=>'{"a":[1]}'};
 const my=fresh();assert.ok(my.sentenceWords(my.getSentence().text).length>0);
});
test('words are matched without case or punctuation',()=>{
 assert.deepEqual(fresh().sentenceWords('The cat, ran!').map(w=>w.key),['the','cat','ran']);
});
