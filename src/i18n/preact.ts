import {Fragment,options} from 'preact';
import {t,currentLocale,localePath} from './core';
// While diffing, Preact wraps each nested array in a Fragment of its own and runs this hook on it. These are the nested
// arrays a parent has already translated, or left alone under translate={false}, so that Fragment must not touch them.
const settled=new WeakSet<object>();
// Fragment props → children before translation. Children are created first, so a translate={false} parent puts them back.
const originals=new WeakMap<object,unknown>();
const children=(value:unknown):unknown=>{
 if(typeof value==='string')return t(value);
 if(Array.isArray(value)){
  if(value.every(item=>typeof item==='string'||typeof item==='number')){const joined=value.join(''),translated=t(joined);if(translated!==joined)return translated;}
  const mapped=value.map(children);
  settled.add(mapped);
  return mapped;
 }
 return value;
};
const restore=(value:unknown):void=>{
 for(const item of Array.isArray(value)?value:[value]){
  if(Array.isArray(item)){settled.add(item);restore(item);}
  else if(item?.type===Fragment){
   if(originals.has(item.props))item.props.children=originals.get(item.props);
   restore(item.props.children);
  }
 }
};
// Translate at render time, including updates, so hydration and interaction use the same copy.
const previous=options.vnode;
options.vnode=vnode=>{
 previous?.(vnode);
 const props=vnode.props as Record<string,unknown>;
 if(vnode.type===Fragment){
  const source=props.children;
  if(currentLocale()==='en'||settled.has(source as object))return;
  originals.set(props,source);
  props.children=children(source);
  return;
 }
 if(typeof vnode.type!=='string')return;
 if(typeof props.href==='string')props.href=localePath(props.href,currentLocale());
 // `translate={false}` marks user-typed or example text. render-to-string drops false attributes, so SSR writes
 // translate="no" (server.ts skips it); the browser takes the boolean DOM property, which also renders as "no".
 const keep=props.translate===false||props.translate==='no';
 if(keep)props.translate=typeof document==='undefined'?'no':false;
 if(currentLocale()==='en')return;
 // The hook sees one vnode: it skips this element's own strings and attributes, those in its Fragments included, but not
 // its descendant elements. A component in here renders later, so its own Fragments need marked elements around their text.
 if(keep){restore(props.children);return;}
 // Translated option labels must not change the values used by toy logic.
 if(vnode.type==='option'&&props.value===undefined&&typeof props.children==='string')props.value=props.children;
 if(vnode.type==='output'){const value=Array.isArray(props.children)?props.children.join(''):String(props.children??'');if(/^[\d\s.,%/+−–-]+$/.test(value))props.dir='ltr';}
 props.children=children(props.children);
 for(const name of ['aria-label','aria-valuetext','title','placeholder','alt'])if(typeof props[name]==='string')props[name]=t(props[name] as string);
 if(typeof props.href==='string')props.href=localePath(props.href,currentLocale());
};
