import '../i18n/preact';
import '../styles/games/gpt-4.css';
import { useRef, useState } from "preact/hooks";
import GoalBar from "./game/GoalBar";
import { usePart } from "./game/usePart";
import PaperBars from "./PaperBars";
import ResultCard, { type GameResult } from "./game/ResultCard";
import { markPlayed } from "../lib/progress";
import { extrasIn, foundIn, GRID, NEEDED, patches, patchStars, pointsIn, questions, visionDetail, weights } from "./vision-patches";

const ink = { stroke: "var(--ink)", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round" } as const;
const SIZE = 300 / GRID, corner = (patch: number) => [patch % GRID * SIZE, Math.floor(patch / GRID) * SIZE] as const;
const bird = (x: number, y: number) => <path d={`M${x - 20} ${y}q10 -13 20 0q10 -13 20 0`} fill="none" {...ink} />;
function Harbour() {
  return <g id="harbour">
    <rect width="300" height="300" fill="var(--paper)" />
    <rect y="165" width="300" height="60" fill="var(--era-chat)" /><rect y="225" width="300" height="75" fill="var(--era-counting)" />
    {bird(38, 42)}{bird(188, 34)}{bird(113, 122)}
    <path d="M90 50q-2-14 12-14q6-12 19-4q15-3 15 10q0 8-9 8z" fill="var(--surface)" {...ink} />
    <path d="M84 188q9-8 18 0t18 0t18 0M92 206q9-8 18 0t18 0" fill="none" stroke="var(--surface)" stroke-width="3" />
    <path d="M36 84L10 144H64Z" fill="var(--surface)" {...ink} /><path d="M36 84V166" fill="none" {...ink} /><path d="M12 166H64L54 196H22Z" fill="var(--era-scale)" {...ink} />
    <text x="37" y="139" text-anchor="middle" fill="var(--ink)" stroke="var(--surface)" stroke-width="5" paint-order="stroke" style="font:700 30px var(--display)">7</text>
    <circle cx="188" cy="194" r="19" fill="var(--surface)" {...ink} /><path d="M188 175V163" {...ink} /><text x="188" y="203" text-anchor="middle" fill="var(--ink)" style="font:700 24px var(--display)">3</text>
    <path d="M228 223q6-24 24-20q18-10 28 6q14 0 18 14z" fill="var(--muted)" {...ink} />
    <path d="M252 62H274L282 212H244Z" fill="var(--surface)" {...ink} /><path d="M250.500 92H275.500L277 118H249ZM247 146H279L280.500 172H245.500Z" fill="var(--era-scale)" {...ink} /><path d="M256 212V194H270V212Z" fill="var(--ink)" />
    <rect x="250" y="34" width="26" height="28" fill="var(--era-counting)" {...ink} /><path d="M244 34L263 12L282 34Z" fill="var(--ink)" />
    <path d="M14 282V262Q14 250 28 250H42V240L50 232L56 240L68 246V254L54 258V282H46V268H24V282ZM14 260L6 248" fill="var(--surface)" {...ink} /><circle cx="54" cy="246" r="2.500" fill="var(--ink)" />
    <path d="M170 262l-8-12M206 262l8-12M172 272l-10 6M204 272l10 6M176 277l-6 10M200 277l6 10" fill="none" {...ink} /><circle cx="161" cy="246" r="5" fill="var(--era-scale)" {...ink} /><circle cx="215" cy="246" r="5" fill="var(--era-scale)" {...ink} />
    <ellipse cx="188" cy="266" rx="20" ry="13" fill="var(--era-scale)" {...ink} /><circle cx="181" cy="263" r="2.500" fill="var(--ink)" /><circle cx="195" cy="263" r="2.500" fill="var(--ink)" />
    <path d="M246 252H282L276 286H252Z" fill="var(--era-chat)" {...ink} /><path d="M246 252Q264 222 282 252" fill="none" {...ink} />
  </g>;
}
const Crop = ({ patch }: { patch: number }) => { const [x, y] = corner(patch); return <svg viewBox={`${x} ${y} ${SIZE} ${SIZE}`} aria-hidden="true"><use href="#harbour" /></svg>; };
const percent = (weight: number) => `${Math.round(weight * 100)}%`;

export default function VisionToy() {
  const [cut, setCut] = useState(false);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const [found, setFound] = useState(0);
  const [slips, setSlips] = useState({ missed: 0, extra: 0 });
  const [over, setOver] = useState(false);
  const played = useRef(false), root = useRef<HTMLDivElement>(null);
  usePart(root, index);
  const touch = () => { if (!played.current) { played.current = true; markPlayed("gpt-4"); } };
  const question = questions[index]!, need = question.needs.length, weight = weights(question), hits = foundIn(question, picked), extra = extrasIn(question, picked), wrong = picked.find(patch => !question.needs.includes(patch));
  const pick = (patch: number) => { if (checked) return; touch(); setPicked(now => now.includes(patch) ? now.filter(p => p !== patch) : [...now, patch]); };
  const check = () => { setChecked(true); setFound(found + pointsIn(question, picked)); setSlips({ missed: slips.missed + need - hits, extra: slips.extra + extra }); };
  const next = () => { if (index + 1 < questions.length) { setIndex(index + 1); setPicked([]); setChecked(false); } else setOver(true); };
  const replay = () => { setCut(false); setIndex(0); setPicked([]); setChecked(false); setFound(0); setSlips({ missed: 0, extra: 0 }); setOver(false); };
  const result: GameResult = {
    slug: "gpt-4", stars: patchStars(found), score: { value: found, max: NEEDED, label: "Points" },
    headline: `I scored ${found} of ${NEEDED} finding the patches three questions needed.`,
    detail: visionDetail(slips.missed, slips.extra),
    idea: "What the report showed: one model took a picture and words in the same question, and answered in words. Others had done this before. OpenAI did not say how it was built.",
    shareText: `I cut a picture into 16 tokens and scored ${found} of ${NEEDED} finding the ones three questions needed.`,
  };
  const ask = !cut ? "A model reads tokens, small pieces of its input. The picture is not made of tokens yet." : "Pick every patch you need to answer this, and no others. An extra patch costs a point.";
  const mark = (patch: number) => !checked ? "" : question.needs.includes(patch) ? " is-needed" : picked.includes(patch) ? " is-miss" : "";
  return <div class="vision-game" ref={root}>
    <GoalBar goal="Turn the picture into tokens, then find the ones each question needs." status={over ? "Done" : `Question ${index + 1} / ${questions.length}`} score={{ value: found, max: NEEDED, label: "Points" }} />
    {over && <>
      <PaperBars title="Simulated bar exam: about what share of test-takers each model beat (%)" rows={[{ label: "GPT-4, in OpenAI’s report", value: 90, text: "90", strong: true }, { label: "GPT-3.5, in the same report", value: 10, text: "10" }, { label: "GPT-4 against first-time test-takers, checked again in 2024", value: 62, text: "62" }]} note="The bar exam is the test for becoming a lawyer in the United States. OpenAI’s comparison group leaned on people retaking it. Eric Martínez compared GPT-4 with people sitting it for the first time. The exam does not measure how well GPT-4 reads pictures." />
      <ResultCard result={result} onReplay={replay} />
    </>}
    {!over && <div class={`vision-board${cut ? " is-cut" : ""}`}>
      <div class="vision-ask"><p class="vision-question">{question.words.map((word, i) => word === "?" || i === 0 ? word : ` ${word}`).join("")}</p><p id="vision-task">{ask}</p></div>
      <div class="vision-picture">
        <svg viewBox="0 0 300 300" role="img" aria-label="A harbour: birds, a boat, a buoy, a lighthouse, a dog, a crab and a bucket."><Harbour /></svg>
        {cut ? <div class="vision-grid" role="group" aria-labelledby="vision-task">{patches.map((patch, i) => <button type="button" key={i} class={mark(i).trim()} style={checked ? { "--veil": 1 - Math.min(1, weight[i]! * need) } : undefined} aria-pressed={picked.includes(i)} aria-disabled={checked} aria-label={checked ? `Patch ${i + 1}: ${patch.shows}, ${percent(weight[i]!)}` : `Patch ${i + 1}: ${patch.shows}`} onClick={() => pick(i)}>
          {checked && weight[i]! >= .015 && <b dir="ltr">{percent(weight[i]!)}</b>}</button>)}</div>
          : <button type="button" class="game-btn is-primary vision-cut" onClick={() => { touch(); setCut(true); }}>Cut it into patches</button>}
      </div>
      <div class="vision-side">
        <p class="vision-label">{cut ? `What the model reads: ${question.words.length} word tokens, 16 patch tokens` : `What the model reads: ${question.words.length} word tokens`}</p>
        <div class="vision-tokens" role="img" aria-label={cut ? "The word tokens, then the 16 patches in reading order." : "The word tokens only."}>
          <div class="vision-words">{question.words.map((word, i) => <span key={i}>{word}</span>)}</div>
          {cut ? <div class="vision-strip">{patches.map((_, i) => <span key={i} class={`${picked.includes(i) ? "is-on" : ""}${mark(i)}`}><Crop patch={i} />{checked && <i style={{ blockSize: `${Math.max(3, weight[i]! * 100)}%` }} />}</span>)}</div>
            : <div class="vision-missing">No picture yet</div>}
        </div>
        {cut && !checked && <button type="button" class="game-btn is-primary" disabled={!picked.length} onClick={check}>Check my patches</button>}
        {checked && <div class="vision-verdict" aria-live="polite">
          <p class="vision-you">{hits === need && !extra ? `Right. The answer is in what you picked: “${question.answer}”` : hits === need ? `You found all it needed, plus ${extra} it did not. The answer: “${question.answer}”` : need === 1 ? `Not there. The answer is in the marked patch: “${question.answer}”` : `You found ${hits} of the ${need} patches it needed. The answer: “${question.answer}”`}</p>
          {wrong !== undefined && <p>{`You picked ${patches[wrong]!.shows}, which this question does not need.`}</p>}
          <p>{index === 0 ? "The numbers are weights: how much the model looks at each patch for this question. They add up to 100%, and say nothing about how sure it is. The buoy has a number too, so it gets a little weight." : index === 1 ? "Same 16 tokens, new question. The weight has moved to the birds." : "This one needs two patches at once: the dog, and the crab it is facing."}</p>
          <button type="button" class="game-btn is-primary" onClick={next}>{index + 1 < questions.length ? "Next question" : "See your score"}</button>
        </div>}
      </div>
    </div>}
    <p class="toy-note">OpenAI has not published how GPT-4 reads pictures. This is the common open approach, from <a href="https://arxiv.org/abs/2010.11929">ViT</a> and <a href="https://arxiv.org/abs/2304.08485">LLaVA</a>. We wrote the clues in each patch by hand. The weights are computed from them.</p>
  </div>;
}
