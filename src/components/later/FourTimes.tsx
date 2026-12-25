import '../../i18n/preact';
// Kaplan et al. 2020, Table 6: size grows as C^0.73, text as C^0.27. Hoffmann et al. 2022, Table 2: about 0.5 each.
// Areas are drawn to scale: a unit square, then the two ways to spend four times as much.
export const rules={kaplan:[.73,.27],chinchilla:[.5,.5]} as const;
export const grow=(rule:keyof typeof rules,budget=4)=>rules[rule].map(e=>budget**e) as [number,number];
const U=52,base=150;
const box=(x:number,w:number,h:number,fill:string)=><rect x={x} y={base-h*U} width={w*U} height={h*U} class={fill}/>;
export default function FourTimes(){
 const [kn,kd]=grow('kaplan'),[cn,cd]=grow('chinchilla');
 return <figure class="four-times" dir="ltr"><svg viewBox="0 0 440 206" role="img" aria-label={`Four times the budget. Kaplan 2020: ${kn.toFixed(1)} times the size, ${kd.toFixed(1)} times the text. Chinchilla 2022: 2 times the size, 2 times the text.`}>
  {box(14,1,1,'diagram-outline')}<text x={14+U/2} y={base+22} text-anchor="middle">Before</text>
  {box(112,kn,kd,'diagram-outline')}<text x={112+kn*U/2} y={base+22} text-anchor="middle">Kaplan, 2020</text><text x={112+kn*U/2} y={base+44} text-anchor="middle" class="four-note">{`size ×${kn.toFixed(1)}, text ×${kd.toFixed(1)}`}</text>
  {box(302,cn,cd,'diagram-fill')}<text x={302+cn*U/2} y={base+22} text-anchor="middle">Chinchilla, 2022</text><text x={302+cn*U/2} y={base+44} text-anchor="middle" class="four-note">size ×2, text ×2</text>
 </svg><figcaption>Four times the budget, spent two ways. Width is model size, height is text read, area is compute.</figcaption></figure>;
}
