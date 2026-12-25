import {useCallback,useEffect,useState} from 'preact/hooks';
import {withSiteBase} from '../../i18n/core';
import {parseVectors,type VectorData} from '../early/parse-vectors';
let cache:Promise<VectorData>|undefined;
async function file(name:string){const response=await fetch(withSiteBase(`/data/${name}`));if(!response.ok)throw new Error(String(response.status));return response;}
export function loadVectors(){
 cache??=Promise.all([file('early-vectors.json').then(r=>r.json()),file('early-vectors.bin').then(r=>r.arrayBuffer())]).then(([json,bin])=>parseVectors(json,bin));
 cache.catch(()=>{cache=undefined;});
 return cache;
}
/** The 300 KB of vectors, fetched only while `wanted`; `retry` starts over after a failure. */
export function useVectors(wanted=true){
 const [data,setData]=useState<VectorData|null>(null),[failed,setFailed]=useState(false);
 const load=useCallback(()=>{setFailed(false);loadVectors().then(setData,()=>setFailed(true));},[]);
 useEffect(()=>{if(wanted&&!data)load();},[wanted]);
 return {data,failed,retry:load};
}
