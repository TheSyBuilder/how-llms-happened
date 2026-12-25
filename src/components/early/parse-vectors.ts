// The shipped GloVe file: one row of small integers per word. It stands apart from vector-game.ts so that the other
// chapters that read it do not also download the daily puzzle and its word lists.
export type VectorData={words:string[];dim:number;vectors:Int8Array;norms:Float32Array;index:Map<string,number>};
export function parseVectors(json:{words:string[];dim:number},buffer:ArrayBuffer):VectorData {
 const vectors=new Int8Array(buffer),{words,dim}=json;
 if(vectors.length!==words.length*dim)throw new Error('Vector file does not match the word list.');
 const norms=new Float32Array(words.length);
 for(let w=0;w<words.length;w++){let s=0;for(let k=0;k<dim;k++){const v=vectors[w*dim+k]!;s+=v*v;}norms[w]=Math.sqrt(s)||1;}
 return {words,dim,vectors,norms,index:new Map(words.map((w,i)=>[w,i]))};
}
