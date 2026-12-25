import '../i18n/preact';
import '../styles/games/chatgpt.css';
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import GoalBar from "./game/GoalBar";
import { usePart } from "./game/usePart";
import ResultCard, { type GameResult } from "./game/ResultCard";
import { markPlayed } from "../lib/progress";

// Part one: rank two replies to a follow-up. The ranking becomes a score, and training makes the higher score likelier.
// Reply 0 uses the chat so far; reply 1 ignores it. `next` is how the trained bot then handles another follow-up.
export const ranking = {
  chat: [["You", "Plan a day in Kyoto."], ["Assistant", "A temple at nine, noodles at noon, then a walk by the river at dusk."], ["You", "Make it shorter."]],
  replies: ["Temple, noodles, river walk.", "Kyoto is a city in Japan. What would you like to know about it?"],
  then: [["You", "Suggest a film for tonight."], ["Assistant", "A long space drama."], ["You", "Something funnier?"]],
  next: ["Then try a comedy about a lost dog.", "A film is a story told with moving pictures. What would you like to know?"],
} as const;
// One comparison nudges a real model by a tiny amount. We draw one large step so it can be seen.
export const chanceAfter = (picked: number, reply: number) => picked === reply ? 90 : 10;

export type Fact = { name?: string; destination?: string };
export type Turn = { role: "You" | "Assistant"; text: string; fact?: Fact };
export type Move = "name" | "trip" | "correction" | "pack" | "rain";
export const moves: Move[] = ["name", "trip", "correction", "pack", "rain"];
export const windows = [4, 6] as const;
export const FINAL_QUESTION = "Who am I, and where are we going?";

// Facts come only from your messages; replies never repeat a name or a city.
export function userTurn(move: Move, name: string): Turn {
  switch (move) {
    case "name": return { role: "You", text: `Hi, I’m ${name}.`, fact: { name } };
    case "trip": return { role: "You", text: "Plan a trip to Kyoto.", fact: { destination: "Kyoto" } };
    case "correction": return { role: "You", text: "Actually, make it Oslo.", fact: { destination: "Oslo" } };
    case "pack": return { role: "You", text: "What should I pack?" };
    case "rain": return { role: "You", text: "Is it rainy there?" };
  }
}

// What the reader can know from the messages that fit in its window.
export function recall(turns: Turn[]): Fact {
  const known: Fact = {};
  for (const turn of turns) if (turn.role === "You" && turn.fact) Object.assign(known, turn.fact);
  return known;
}
export const inWindow = (turns: Turn[], size: number) => size <= 0 ? [] : turns.slice(-size);

// `all` is the whole chat: it tells a place that slid out of view from one nobody has named yet.
export function reply(move: Move, context: Turn[], all: Turn[] = context): string {
  const { destination } = recall(context), said = recall(all).destination !== undefined;
  switch (move) {
    case "name": return "Nice to meet you!";
    case "trip": return "Great choice. Let’s plan it.";
    case "correction": return "Changed. New plan noted.";
    case "pack": return destination === "Oslo" ? "Warm layers and a rain jacket." : destination === "Kyoto" ? "Light layers and comfy shoes." : said ? "Pack for where? I’ve lost track." : "Pack for where? You haven’t said yet.";
    case "rain": return destination === "Oslo" ? "Often. Bring an umbrella." : destination === "Kyoto" ? "Sometimes, mostly in June." : said ? "Where is “there”? I’ve lost track." : "Where is “there”? You haven’t said yet.";
  }
}

// Each reply is written from the window: the earlier messages that fit, plus the new one.
export function chat(order: Move[], name: string, size: number): Turn[] {
  const turns: Turn[] = [];
  for (const move of order) {
    const said = userTurn(move, name);
    turns.push(said, { role: "Assistant", text: reply(move, [...inWindow(turns, size), said], turns) });
  }
  return turns;
}

export function finalAnswer(turns: Turn[], size: number, name: string) {
  const known = recall(inWindow(turns, size));
  const remembered = known.name === name && known.destination === "Oslo";
  const text = known.name && known.destination ? `You’re ${known.name}, and we’re going to ${known.destination}.`
    : known.name ? `You’re ${known.name}. Where are we going?`
    : known.destination ? `We’re going to ${known.destination}. Sorry, what’s your name?`
    : "Sorry, I don’t know your name or where we’re going.";
  return { known, remembered, text };
}

// The smallest window whose last messages still hold your name and the Oslo correction.
export function smallestWindow(turns: Turn[], name: string) {
  for (let size = 1; size <= turns.length; size++) if (finalAnswer(turns, size, name).remembered) return size;
  return null;
}
export const windowStars = (size: number, remembered: boolean): 0 | 2 | 3 => !remembered ? 0 : size <= 4 ? 3 : 2;
export const messages = (count: number) => count === 1 ? "1 message" : `${count} messages`;

/** Why it remembered or forgot, and what would have worked. */
export function chatDetail(known: Fact, size: number): string {
  const name = known.name !== undefined, oslo = known.destination === "Oslo";
  if (name && oslo) return size === 4 ? "You said your name and the Oslo change last, so both were still in view." : "Your name and the Oslo change were both still in view. Say them last and 4 messages are enough.";
  if (name) return "The Oslo change had slid out of view. Say it and your name last, and 4 messages are enough.";
  if (oslo) return "Your name had slid out of view. Say it and the Oslo change last, and 4 messages are enough.";
  return "Your name and the Oslo change had both slid out of view. Say them last, and 4 messages are enough.";
}
export function chatResult(size: number, remembered: boolean, known: Fact): GameResult {
  return {
    slug: "chatgpt",
    headline: remembered ? `It remembered both with a ${size}-message window.` : `It forgot with a ${size}-message window.`,
    detail: chatDetail(known, size),
    idea: "What OpenAI changed: it moved InstructGPT’s recipe to conversation. People wrote example chats and ranked replies, and both were used to train the model.",
    score: { value: size, label: "Memory window" },
    stars: windowStars(size, remembered),
    shareText: remembered ? `I squeezed a chatbot’s memory down to ${size} messages and it still remembered my name and my change of plans.` : `I squeezed a chatbot’s memory down to ${size} messages and it forgot me. Can you keep it remembering?`,
  };
}

const labels: Record<Move, string> = { name: "Say your name", trip: "Plan a trip to Kyoto", correction: "Change it to Oslo", pack: "Ask what to pack", rain: "Ask about rain" };

type Line = readonly [string, string];
const Sample = ({ lines, label }: { lines: readonly Line[]; label: string }) => <ol class="chat-sample" aria-label={label}>{lines.map(([role, text]) =>
  <li class={`chat-turn is-${role === "You" ? "you" : "bot"}`}><small>{role}</small><p>{text}</p></li>)}</ol>;

function RankStep({ picked, onPick, onNext }: { picked: number | null; onPick: (reply: number) => void; onNext: () => void }) {
  const next = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { if (picked !== null) next.current?.focus({ preventScroll: true }); }, [picked]);
  return <div class="chat-rank">
    <Sample lines={ranking.chat} label="A short chat" />
    <h3 id="chat-rank-ask">Which reply would you rather get?</h3>
    <div class="game-choices" role="group" aria-labelledby="chat-rank-ask">{ranking.replies.map((text, i) =>
      <button type="button" disabled={picked !== null} aria-pressed={picked === null ? undefined : picked === i} onClick={() => onPick(i)}><span>{text}</span>
        <span class="chat-chance"><small>{picked === null ? "Chance of this kind of reply: 50%" : `Chance of this kind of reply: ${chanceAfter(picked, i)}%`}</small><span class="game-meter-track"><span class="game-meter-fill" style={`--value:${(picked === null ? 50 : chanceAfter(picked, i)) / 100}`} /></span></span></button>)}</div>
    {picked !== null && <div class="chat-trained" role="status">
      <p><strong>Your ranking is now a training signal.</strong> A second model learns to score replies the way you ranked them. The chat model is then trained to write replies that score well.</p>
      <h3>The same bot in a new chat</h3>
      <Sample lines={[...ranking.then, ["Assistant", ranking.next[picked]!]]} label="A new chat after training" />
      <p>{picked === 0 ? "It used the chat so far, like the reply you chose. OpenAI’s trainers ranked replies this way to teach ChatGPT." : "It ignored the chat so far, like the reply you chose. Training follows the ranking, whatever it rewards. OpenAI’s trainers ranked replies this way to teach ChatGPT."}</p>
      <button type="button" class="game-btn is-primary" ref={next} onClick={onNext}>Now test its memory</button>
    </div>}
  </div>;
}

export default function ConversationToy() {
  const [picked, setPicked] = useState<number | null>(null);
  const [ranked, setRanked] = useState(false);
  const [size, setSize] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [order, setOrder] = useState<Move[]>([]);
  const [result, setResult] = useState<GameResult | null>(null);
  const played = useRef(false), root = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const part = !ranked ? "rank" : size === null ? "window" : "chat";
  usePart(root, part);
  const touch = () => { if (!played.current) { played.current = true; markPlayed("chatgpt"); } };
  const who = name.trim() || "Sam";
  const turns = size === null ? [] : chat(order, who, size);
  const done = order.length === moves.length;
  const final = size !== null && done ? finalAnswer(turns, size, who) : null;
  // The log scrolls inside its own box, so the page and the buttons under it stay where they are.
  useLayoutEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [order]);
  const send = (move: Move) => {
    touch();
    const next = [...order, move];
    setOrder(next);
    if (next.length === moves.length && size !== null) {
      const { remembered, known } = finalAnswer(chat(next, who, size), size, who);
      setResult(chatResult(size, remembered, known));
    }
  };
  const restart = () => { setPicked(null); setRanked(false); setSize(null); setOrder([]); setResult(null); };
  // Index of the first earlier message the reader can still see alongside your next one.
  const firstKept = size === null ? 0 : Math.max(0, turns.length - size);
  const goal = part === "rank" ? "Pick the better reply, and see what your choice trains." : part === "window" ? "Choose how much of the chat it can read." : "Make it remember your name and the change to Oslo. Choose what to say last.";
  const status = part === "rank" ? "Part 1 of 2" : size === null ? "Part 2 of 2" : `It reads ${size} messages · Sent ${order.length} / ${moves.length}`;
  return <div class="chat-game" ref={root}>
    <GoalBar goal={goal} status={status} />
    {part === "rank" ? <RankStep picked={picked} onPick={(reply) => { touch(); setPicked(reply); }} onNext={() => setRanked(true)} />
    : size === null ? <div class="chat-setup">
      <label class="chat-name">Your name <input type="text" dir="auto" maxLength={16} autoComplete="off" placeholder="Sam" value={name} onInput={e => setName(e.currentTarget.value)} /></label>
      <p id="chat-window-help">Before each reply, a chat model reads the chat again, but only the latest part of it. That part is its memory window. You will send five messages and it will answer each one. How many of the latest messages may it read? Fewer is harder.</p>
      <div class="game-choices" role="group" aria-labelledby="chat-window-help">{windows.map(value => <button type="button" key={value} onClick={() => { touch(); setSize(value); }}>{messages(value)}</button>)}</div>
    </div> : <>
      <ol class="chat-log" ref={log} aria-label="Conversation" tabIndex={0}>
        {turns.length === 0 && <li class="chat-empty">Nothing said yet. Send a message below.</li>}
        {turns.map((turn, i) => {
        const forgotten = i < firstKept;
        return <>
          {i === firstKept && i > 0 && <li class="chat-edge" key="edge">Memory window starts here</li>}
          <li key={i} class={`chat-turn is-${turn.role === "You" ? "you" : "bot"}${forgotten ? " is-forgotten" : ""}`}>
            <small>{forgotten ? `${turn.role} · forgotten` : turn.role}</small>
            <p>{turn.text}</p>
          </li>
        </>;
      })}</ol>
      {final ? <div class={`chat-final${final.remembered ? " is-good" : " is-bad"}`} aria-live="polite">
        <small>You</small><p>{FINAL_QUESTION}</p>
        <small>Assistant</small><output>{final.text}</output>
      </div> : <div class="chat-moves" role="group" aria-label="Send a message">{moves.map(move =>
        <button type="button" class="game-btn" key={move} disabled={order.includes(move) || move === "correction" && !order.includes("trip")} onClick={() => send(move)}>{labels[move]}</button>)}
      </div>}
      {result && <ResultCard result={result} onReplay={restart} />}
    </>}
    <p class="toy-note">A scripted chat. We wrote the replies, and one ranking moves the bars far more than it would in real training. No language model runs here.</p>
  </div>;
}
