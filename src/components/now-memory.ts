// The memory bar. Every message leaves notes in each layer, and the bar holds a fixed number of units.
// The messages and their numbers are invented. The rounding and the matching are computed.
export const CAPACITY = 16, LAYERS = 4;
export type Bits = 8 | 4 | 2;
export type Message = { text: string; look: number[] };
export type Ask = { question: string; note: number };
export type Round = { messages: Message[]; asks: Ask[] };

// Eight coarse steps give each message its numbers; `shift` moves them a little, so two notes can be nearly alike.
const STEPS = [-.9, -.3, .3, .9];
const noise = (seed: number) => { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); };
const numbers = (topic: number, shift = 0) => Array.from({ length: 8 }, (_, i) => {
  const base = STEPS[Math.floor(noise(topic * 31 + i * 7 + 1) * 4)]!;
  return Math.max(-1, Math.min(1, base + (noise(topic * 17 + i * 5 + shift * 101 + 3) - .5) * .4));
});
const say = (text: string, topic: number, shift = 0): Message => ({ text, look: numbers(topic, shift) });

export const rounds: Round[] = [
  {
    messages: [say("My train was late again.", 1), say("Noor can’t eat nuts.", 2), say("That song is stuck in my head.", 3), say("There are four of us.", 4)],
    asks: [{ question: "What should the kitchen leave out?", note: 1 }, { question: "How many seats?", note: 3 }],
  },
  {
    messages: [say("The flat is on the third floor.", 5), say("Sami’s birthday is on Friday.", 6), say("The key is under the blue pot.", 7), say("The bakery shuts at six.", 8), say("The cat is called Miso.", 9), say("The parcel goes to number 12.", 10), say("Rent is due on the first.", 11), say("The good torch is in the car.", 12), say("I burnt the toast again.", 27), say("That film was far too long.", 28)],
    asks: [{ question: "Where is the key?", note: 2 }, { question: "What is the cat called?", note: 4 }],
  },
  {
    messages: [
      say("The train there is at 09:40.", 13), say("The train back is at 19:40.", 13, 1), say("The bike lock opens with 7315.", 14), say("The front door opens with 7351.", 14, 1),
      say("Lunch is at the harbour.", 15), say("Bring the green tent.", 16), say("Omar drives the van.", 17), say("The lake is cold in May.", 18),
      say("The map is in the glovebox.", 19), say("Pack two towels each.", 20), say("Lina takes the photos.", 21), say("The stove needs gas.", 22),
      say("Phones off after ten.", 23), say("The old bridge is closed.", 24), say("Dana brings the soup.", 25), say("Meet by the clock tower.", 26),
    ],
    asks: [{ question: "When is the train back?", note: 1 }, { question: "What opens the front door?", note: 3 }, { question: "Who drives the van?", note: 6 }, { question: "Where do we meet?", note: 15 }],
  },
];
export const QUESTIONS = rounds.reduce((sum, round) => sum + round.asks.length, 0);

// Two units hold one layer's notes at 8 bits.
export const noteUnits = (shared: boolean, bits: Bits) => (shared ? 1 : LAYERS) * 2 * bits / 8;
export const store = (look: number[], bits: Bits) => { const top = 2 ** bits - 1; return look.map(v => Math.round((v + 1) / 2 * top) / top * 2 - 1); };
const distance = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + (v - b[i]!) ** 2, 0);

export type Reply = { question: string; found: number | null; right: boolean; why: "right" | "dropped" | "blurred" };
// Each question carries the exact numbers it is after and takes the closest kept note. A tie goes to the earlier one.
export function answer(round: Round, kept: boolean[], bits: Bits): Reply[] {
  return round.asks.map(({ question, note }) => {
    let found: number | null = null, best = Infinity;
    round.messages.forEach((message, i) => {
      if (!kept[i]) return;
      const d = distance(round.messages[note]!.look, store(message.look, bits));
      if (d < best - 1e-9) { best = d; found = i; }
    });
    const right = found === note;
    return { question, found, right, why: right ? "right" : kept[note] ? "blurred" : "dropped" };
  });
}
/** One line about how this player did. Only 2 bits can blur two notes together. */
export function memoryDetail(dropped: number, blurred: number): string {
  if (dropped && blurred) return `You dropped ${dropped} of the notes the questions needed, and 2 bits blurred ${blurred} more.`;
  if (dropped === 1) return "You dropped 1 note that a question needed.";
  if (dropped) return `You dropped ${dropped} notes that the questions needed.`;
  if (blurred) return `You kept every note the questions needed, but 2 bits blurred ${blurred} of them into another note.`;
  return "You kept every note the questions needed, and kept them sharp enough to tell apart.";
}
export const memoryStars = (right: number): 0 | 1 | 2 | 3 => right >= QUESTIONS ? 3 : right >= 6 ? 2 : right >= 3 ? 1 : 0;

// DeepSeek-V4.1-Flash report, Figure 1(b): bytes of global cache kept for each token read.
export const published = [
  { model: "DeepSeek-V1", when: "November 2023", bytes: 389120 },
  { model: "DeepSeek-V3.2", when: "December 2025", bytes: 48068 },
  { model: "DeepSeek-V4-Flash", when: "April 2026", bytes: 3514 },
  { model: "DeepSeek-V4.1-Flash", when: "September 2026", bytes: 890 },
];
export const tokensPerGigabyte = (bytes: number) => Math.floor(1e9 / bytes);
