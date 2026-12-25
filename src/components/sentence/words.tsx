import {t} from '../../i18n/core';
// Messages carry these placeholders for typed words, so a catalog can translate and reorder the sentence but never the words.
export const W1='\uE000',W2='\uE001',W3='\uE002';
/** The same for an aria-label. A plain template would translate a typed “money” if the page also has “money” as a label. */
export const labelWith=(message:string,...words:string[])=>t(message).replace(/[\uE000-\uE002]/g,slot=>words[slot.charCodeAt(0)-0xE000]!);
export function withWords(message:string,...words:string[]){
 return <>{t(message).split(/([\uE000-\uE002])/).map(part=>{
  const i=part.length===1?part.charCodeAt(0)-0xE000:-1;
  return i>=0&&i<3?<bdi translate={false}>{words[i]}</bdi>:part;
 })}</>;
}
