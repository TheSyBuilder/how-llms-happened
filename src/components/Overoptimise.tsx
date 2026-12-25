import '../i18n/preact';
import { useState } from "preact/hooks";

// Stiennon et al. 2020, Figure 5, read off the printed figure to the nearest percent. Each stop is one model trained with a
// different penalty. `kl` is how far it moved from the supervised model, `judge` is the share of its summaries the reward
// model predicts people will prefer to the human-written one, and `people` is the share they did prefer.
export const PRESSURE = [
  { kl: 0, judge: 37, people: 24 },
  { kl: 2, judge: 55, people: 37 },
  { kl: 6, judge: 68, people: 42 },
  { kl: 9, judge: 75, people: 47 },
  { kl: 21, judge: 87, people: 46 },
  { kl: 68, judge: 99, people: 42 },
  { kl: 260, judge: 100, people: 6 },
] as const;
export const BEST_STOP = PRESSURE.reduce((best, p, i) => p.people > PRESSURE[best]!.people ? i : best, 0);
/** Points of real preference given up by stopping here. */
export const stopLoss = (stop: number) => PRESSURE[BEST_STOP]!.people - PRESSURE[stop]!.people;

// The figure spaces its axis by log(1 + KL).
const x = (i: number) => 44 + Math.log1p(PRESSURE[i]!.kl) / Math.log1p(PRESSURE[6].kl) * 300;
const y = (v: number) => 206 - v * 1.86;
const path = (key: "judge" | "people", end: number) => "M" + PRESSURE.slice(0, end + 1).map((p, i) => `${x(i)} ${y(p[key])}`).join("L");

export default function Overoptimise({ onDone, onTouch }: { onDone: (stop: number) => void; onTouch: () => void }) {
  const [at, setAt] = useState(0);
  const [stop, setStop] = useState<number | null>(null);
  const locked = stop !== null, now = PRESSURE[at]!;
  return <div class="hf-push">
    <figure><svg viewBox="0 0 360 248" role="img" aria-label={locked
      ? "The judge's prediction climbs from 37% to 100%. Real preference climbs from 24% to 47%, then falls to 6%."
      : `The judge predicts people will prefer ${now.judge}% of this model's summaries. What people really preferred is hidden.`}>
      {[0, 25, 50, 75, 100].map(v => <g><path d={`M38 ${y(v)}H352`} class="hf-grid" /><text x="32" y={y(v) + 4} text-anchor="end">{v}</text></g>)}
      <text x="38" y="10">% of summaries that beat the human-written one</text>
      <text x="44" y="226">Barely pushed</text><text x="350" y="226" text-anchor="end">Pushed hard</text>
      <text x="197" y="244" text-anchor="middle">How far training moved the model</text>
      <path d={path("judge", locked ? 6 : at)} class="hf-line is-judge" />
      {locked && <path d={path("people", 6)} class="hf-line is-people" />}
      {locked && PRESSURE.map((p, i) => <circle cx={x(i)} cy={y(p.people)} r="4" class="hf-point" />)}
      <path d={`M${x(at)} ${y(0)}V${y(100)}`} class="hf-stop" />
      <circle cx={x(at)} cy={y(now.judge)} r="7" class="hf-dot is-judge" />
      {locked && <rect x={x(at) - 7} y={y(now.people) - 7} width="14" height="14" class="hf-dot is-people" />}
    </svg><figcaption><span><i class="is-judge" aria-hidden="true" />What the judge predicts</span><span><i class="is-people" aria-hidden="true" />{locked ? "What people preferred" : "What people preferred (hidden)"}</span></figcaption></figure>
    <div class="hf-dial">
      <p>In 2020, OpenAI trained models to write summaries that a learned judge would like. Then people compared each summary with one a person wrote. How often did the model’s win?</p>
      <label for="hf-pressure">How hard to push <b>{`Judge says ${now.judge}%`}</b></label>
      <input id="hf-pressure" type="range" min={0} max={PRESSURE.length - 1} step={1} value={at} aria-valuetext={`Setting ${at + 1} of ${PRESSURE.length}. The judge says ${now.judge}%${locked ? `, people say ${now.people}%` : ""}.`} onInput={e => { onTouch(); setAt(+e.currentTarget.value); }} />
      {locked ? <div class="hf-after" aria-live="polite"><p><strong>{`At your stop, people preferred ${PRESSURE[stop]!.people}%.`}</strong> {stop === BEST_STOP ? "That is the peak." : `The peak was ${PRESSURE[BEST_STOP]!.people}%.`} Past it, the judge kept promising more while people liked the summaries less. At the far end it said 100% and people said 6%.</p>
        <p>Move the slider to look around.</p>
        <button type="button" class="game-btn is-primary" onClick={() => onDone(stop)}>See my result</button></div>
        : <button type="button" class="game-btn is-primary" onClick={() => { onTouch(); setStop(at); }}>Stop here and ask people</button>}
    </div>
  </div>;
}
