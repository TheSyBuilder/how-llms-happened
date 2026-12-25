import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

// usePart.ts with one hook slot, so the effect can be run the way Preact runs it: after a render whose inputs changed.
let ref,ran;
const hooks={useRef:value=>ref??={current:value},useLayoutEffect:(effect,inputs)=>{if(!ran||inputs.some((v,i)=>v!==ran[i])){ran=inputs;effect();}}};
const {outputText}=ts.transpileModule(readFileSync(new URL('../src/components/game/usePart.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}});
const api={};new Function('require','exports',outputText)(()=>hooks,api);

function page({top=-300,held='body',card=false,reduce=false}={}){
 ref=undefined;ran=undefined;const log=[];
 const body={},goal={focus:options=>log.push(['focus',options])},outside={matches:()=>false},field={matches:s=>s.includes('textarea')},button={matches:()=>false};
 const bar={querySelector:()=>goal,getBoundingClientRect:()=>({top,bottom:top+110}),scrollIntoView:options=>log.push(['scroll',options])};
 const root={querySelector:s=>s==='.goal-bar'?bar:card?{}:null,contains:node=>node===field||node===button,
  ownerDocument:{body,activeElement:{body,outside,field,button}[held],defaultView:{innerHeight:844,matchMedia:()=>({matches:reduce})}}};
 return {log,render:part=>api.usePart({current:root},part)};
}

test('nothing moves on the first load or while the part stays the same',()=>{
 const {log,render}=page();render(0);render(0);render(0);assert.deepEqual(log,[]);
});
test('a new part brings a goal that is out of view back, and gives it the focus',()=>{
 const {log,render}=page();render(0);render(1);
 assert.deepEqual(log,[['focus',{preventScroll:true}],['scroll',{block:'start',behavior:'smooth'}]]);
 render(1);assert.equal(log.length,2);
});
test('a goal cut off at the bottom of the screen counts as out of view',()=>{
 const {log,render}=page({top:800});render(0);render(1);assert.equal(log.at(-1)[0],'scroll');
});
test('a goal already in view gets the focus and the page stays still',()=>{
 const {log,render}=page({top:40});render(0);render(1);assert.deepEqual(log.map(([kind])=>kind),['focus']);
});
test('reduced motion jumps instead of gliding',()=>{
 const {log,render}=page({reduce:true});render(0);render(1);assert.equal(log.at(-1)[1].behavior,'instant');
});
test('the focus stays in a text field and with anything outside the game',()=>{
 for(const held of ['field','outside']){const {log,render}=page({held});render(0);render(1);assert.deepEqual(log.map(([kind])=>kind),['scroll'],held);}
 const {log,render}=page({held:'button'});render(0);render(1);assert.equal(log[0][0],'focus');
});
test('a result card looks after its own place',()=>{
 const {log,render}=page({card:true});render(0);render('done');assert.deepEqual(log,[]);
});
