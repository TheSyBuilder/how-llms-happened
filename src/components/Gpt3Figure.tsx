import '../i18n/preact';
import '../styles/games/gpt-3-figure.css';
// Accuracy on the "remove the junk symbols" task. Brown et al. 2020, Appendix H, Table H.1, "Symbol Insertion".
export const symbolTask = [
  { size: "175 billion", at: [8.26, 45.4, 67.2], kind: "big" },
  { size: "13 billion", at: [0.89, 6.62, 27.3], kind: "mid" },
  { size: "1.3 billion", at: [0, 1.18, 4.18], kind: "small" },
] as const;
const X = [70, 205, 340], y = (value: number) => 226 - value * 2.8;
const text = (value: number) => (value < 10 && value > 0 ? value.toFixed(1) : value.toFixed(0));
export default function Gpt3Figure() {
  return (
    <figure class="paper-bars g3-figure">
      <p class="paper-bars-title">Same task, more examples, three model sizes: accuracy (%)</p>
      <svg viewBox="0 0 440 266" role="img" aria-label="Accuracy with no example, 1 example and 100 examples. 175 billion parameters: 8, 45 and 67 percent. 13 billion: 1, 7 and 27 percent. 1.3 billion: 0, 1 and 4 percent.">
        <g class="g3-grid">{[0, 20, 40, 60].map((v) => <><path d={`M44 ${y(v)}H352`} /><text x="36" y={y(v) + 5} text-anchor="end">{v}</text></>)}</g>
        <g class="g3-axis">{["No example", "1 example", "100 examples"].map((label, i) => <text x={X[i]} y="250" text-anchor="middle">{label}</text>)}</g>
        {symbolTask.map(({ size, at, kind }) => <g class={`g3-line is-${kind}`}>
          <path d={`M${at.map((v, i) => `${X[i]} ${y(v).toFixed(1)}`).join("L")}`} />
          {at.map((v, i) => <circle cx={X[i]} cy={y(v)} r="5" />)}
          {kind !== "small" && at.map((v, i) => (i > 0 || kind === "big") && <text class="g3-value" x={X[i]} y={y(v) - 11} text-anchor="middle">{text(v)}</text>)}
          <text class="g3-name" x="352" y={y(at[2]) + 5}>{size}</text>
        </g>)}
      </svg>
      <figcaption>Taking stray symbols out of a word. Table H.1 of the GPT-3 paper. Sizes are numbers of parameters, the values a model learns in training. The gaps along the bottom are not to scale.</figcaption>
    </figure>
  );
}
