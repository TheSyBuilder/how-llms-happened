// The Chinchilla budget on one map for every round. Both axes multiply: each grid line is ten times the last.
// A budget is the slanted line parameters × tokens = compute / 6; a bigger budget sits further out, so the box grows.
const left=52,right=432,top=16,bottom=214;
export const axis={params:[7,12.5],tokens:[7,15.2]} as const;
export const mapX=(params:number)=>left+(Math.log10(params)-axis.params[0])/(axis.params[1]-axis.params[0])*(right-left);
export const mapY=(tokens:number)=>bottom-(Math.log10(tokens)-axis.tokens[0])/(axis.tokens[1]-axis.tokens[0])*(bottom-top);
const marks:Record<number,string>={8:'100M',9:'1B',10:'10B',11:'100B',12:'1T',13:'10T',14:'100T'};
export default function ExperimentVisual({params,tokens,budgets,label}:{params:number;tokens:number;budgets:number[];label:string}){
 const line=(compute:number)=>{
  const at=(p:number)=>`${mapX(p).toFixed(1)} ${mapY(compute/6/p).toFixed(1)}`;
  // Cut where the line leaves the map, at either edge.
  const from=Math.max(10**axis.params[0],compute/6/10**axis.tokens[1]),to=Math.min(10**axis.params[1],compute/6/10**axis.tokens[0]);
  return `M${at(from)}L${at(to)}`;
 };
 return <figure class="experiment-visual budget-visual" dir="ltr"><svg viewBox="0 -14 440 276" role="img" aria-label={label}>
  {[8,9,10,11,12].map(e=><g><path class="budget-grid" d={`M${mapX(10**e)} ${top}V${bottom}`}/><text class="budget-tick" x={mapX(10**e)} y={bottom+20} text-anchor="middle">{marks[e]}</text></g>)}
  {[8,10,12,14].map(e=><g><path class="budget-grid" d={`M${left} ${mapY(10**e)}H${right}`}/><text class="budget-tick" x={left-6} y={mapY(10**e)+5} text-anchor="end">{marks[e]}</text></g>)}
  <rect x={left} y={mapY(tokens)} width={mapX(params)-left} height={bottom-mapY(tokens)} class="diagram-fill"/>
  {budgets.map((compute,i)=><path class={i===budgets.length-1?'budget-line':'budget-line is-past'} d={line(compute)}/>)}
  <path d={`M${left} ${top}V${bottom}H${right}`} class="diagram-line"/>
  <circle class="budget-corner" cx={mapX(params)} cy={mapY(tokens)} r="8"/>
  <text x={left} y={top-10}>↑ Tokens read</text>
  <text x={right} y={bottom+42} text-anchor="end">Model size →</text>
 </svg><figcaption>{budgets.length>1?'Each line is ×10 across, ×100 up. Solid: every split this budget can buy. Dashed: the smaller budgets before it.':'Each line is ×10 across, ×100 up. The slanted line is every split this budget can buy.'}</figcaption></figure>;
}
