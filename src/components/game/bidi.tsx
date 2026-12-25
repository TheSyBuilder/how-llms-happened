import {t,currentLocale} from '../../i18n/core';
import {latinRuns,modelNames} from '../../i18n/runs';
// In Arabic, an English word in curly quotes or a score like "85 / 100" sits between right-to-left
// letters and gets reordered ("100 / 85", ”word“). Isolating each run keeps it in reading order.
const runs=/(“[^“”؀-ۿ]*[A-Za-z][^“”؀-ۿ]*”|\d[\d.,]*(?:\s*\/\s*\d[\d.,]*)+)/;
const whole=(text:string)=>{
 const parts=text.split(modelNames);
 return parts.length===1?text:parts.map((part,i)=>i%2?<span class="model-name">{part}</span>:part);
};
/** Translates a title and keeps a model name such as GPT-4 on one line. The server does the same to the built page. */
export const keepNames=(text:string)=>typeof document==='undefined'?text:whole(t(text));
const isolate=(text:string,pattern:RegExp)=>{
 if(currentLocale()!=='ar')return keepNames(text);
 const parts=t(text).split(pattern);
 return parts.length===1?whole(parts[0]!):parts.map((part,i)=>i%2?<bdi dir="ltr">{whole(part)}</bdi>:whole(part));
};
export const isolateRuns=(text:string)=>isolate(text,runs);
/** For text around Latin names, such as a chapter title: isolates every name and number, not only quotes and scores. */
export const isolateNames=(text:string)=>isolate(text,latinRuns);
