import '../i18n/preact';
import '../styles/games/paper-bars.css';
export type PaperBar = { label: string; value: number; text?: string; strong?: boolean };
// Published numbers as labelled bars. `max` is the value a full bar stands for.
export default function PaperBars({ title, rows, max = 100, note }: { title: string; rows: PaperBar[]; max?: number; note?: string }) {
  return (
    <figure class="paper-bars">
      <p class="paper-bars-title">{title}</p>
      {rows.map((row) => (
        <div class={`game-meter${row.strong ? " is-strong" : ""}`}>
          <span class="game-meter-label"><span>{row.label}</span> <b dir="ltr">{row.text ?? row.value.toFixed(1)}</b></span>
          <span class="game-meter-track"><span class="game-meter-fill" style={`--value:${row.value / max}`} /></span>
        </div>
      ))}
      {note && <figcaption>{note}</figcaption>}
    </figure>
  );
}
