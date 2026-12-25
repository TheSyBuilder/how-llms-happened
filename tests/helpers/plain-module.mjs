import {readFileSync} from 'node:fs';
import ts from 'typescript';
/** Runs one TypeScript module that imports nothing at run time. */
export function plainModule(path){
 const {outputText}=ts.transpileModule(readFileSync(new URL(`../../src/${path}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const api={};new Function('exports',outputText)(api);return api;
}
/** The word vectors the site ships. */
export function shippedVectors(){
 const file=name=>readFileSync(new URL(`../../public/data/${name}`,import.meta.url)),bin=file('early-vectors.bin');
 return plainModule('components/early/parse-vectors.ts').parseVectors(JSON.parse(file('early-vectors.json')),bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length));
}
