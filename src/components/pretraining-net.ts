// Two copies of one tiny learner. Each word owns two numbers, so it is a dot on a map.
// Reading trains the dots to predict how sentences end. Labels then train a rating on top of them.
export type Vec = readonly [number, number];
export const words = ["delightful", "dreadful", "lovely", "tedious", "splendid", "awful", "excellent", "terrible"] as const;
export const positive: Record<string, 0 | 1> = { delightful: 1, dreadful: 0, lovely: 1, tedious: 0, splendid: 1, awful: 0, excellent: 1, terrible: 0 };
export const endings = ["stayed for the credits", "told a friend", "bought the poster", "went again", "left early", "got a refund", "checked the time", "fell asleep"] as const;
// Which three endings each word was read with. No ending gives a rating, and no two words in a group have the same three.
const usual: Record<string, readonly number[]> = {
  delightful: [0, 1, 2], lovely: [1, 2, 3], splendid: [3, 0, 2], excellent: [0, 1, 3],
  dreadful: [4, 5, 6], tedious: [6, 7, 4], awful: [5, 7, 6], terrible: [5, 4, 7],
};
// One word is read only in sentences that usually go with the other group.
export const sentencesFor = (misled: number) => words.map((word, i) => ({ word, ends: i === misled ? usual[word]!.map((end) => (end + 4) % 8) : [...usual[word]!] }));

// Both learners start from the same tiny scatter, with the two groups mixed.
const tiny = (list: readonly Vec[]): Vec[] => list.map(([x, y]) => [x * 0.06, y * 0.06]);
const start = tiny([[-0.16, 0.2], [-0.24, -0.1], [0.2, 0.22], [0.12, -0.2], [0.26, 0.02], [-0.1, 0.06], [-0.2, -0.26], [0.16, 0.1]]);
const outStart = tiny([[0.1, -0.05], [-0.06, 0.09], [0.04, 0.08], [-0.08, -0.07], [0.07, 0.05], [-0.05, -0.1], [0.03, -0.09], [-0.04, 0.02]]);
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]!;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function readSentences(misled: number, passes = 19, rate = 0.12): Vec[] {
  const dots = start.map((v) => [...v]), out = outStart.map((v) => [...v]);
  const sentences = sentencesFor(misled);
  for (let pass = 0; pass < passes; pass++) for (const [i, { ends }] of sentences.entries()) for (const end of ends) {
    const e = dots[i]!, scores = out.map((o) => Math.exp(dot(o, e))), total = scores.reduce((a, b) => a + b, 0);
    const back = [0, 0];
    out.forEach((o, k) => {
      const error = scores[k]! / total - (k === end ? 1 : 0);
      for (const d of [0, 1]) { back[d]! += error * o[d]!; o[d]! -= rate * error * e[d]!; }
    });
    for (const d of [0, 1]) e[d]! -= rate * back[d]!;
  }
  return dots.map((v) => [v[0]!, v[1]!] as const);
}

export type Learner = { dots: Vec[]; line: Vec | null; chance: number[] };
// Fine-tuning: a fresh rating output, then every labelled word in turn. Labelled dots move too.
export function teach(from: readonly Vec[], labelled: readonly string[], passes = 250, outRate = 0.3, dotRate = 0.15): Learner {
  const dots = from.map((v) => [...v]), w = [0, 0];
  for (let pass = 0; pass < passes; pass++) for (const word of labelled) {
    const e = dots[words.indexOf(word as (typeof words)[number])]!, error = sigmoid(dot(w, e)) - positive[word]!, old = [...w];
    for (const d of [0, 1]) { w[d]! -= outRate * error * e[d]!; e[d]! -= dotRate * error * old[d]!; }
  }
  return { dots: dots.map((v) => [v[0]!, v[1]!] as const), line: labelled.length ? [w[0]!, w[1]!] : null, chance: dots.map((e) => sigmoid(dot(w, e))) };
}
export const blank = start;

// A learner "gets" a review when it is at least 80% sure of the right rating.
export const SURE = 0.8;
export type Verdict = "right" | "wrong" | "unsure";
export function verdict(word: string, chance: number): Verdict {
  const sure = positive[word] ? chance : 1 - chance;
  return sure >= SURE ? "right" : sure <= 1 - SURE ? "wrong" : "unsure";
}
export const rightCount = (learner: Learner) => learner.chance.filter((chance, i) => verdict(words[i]!, chance) === "right").length;
// Labels a learner needs when the given order is continued with the remaining words.
export function labelsNeeded(order: readonly string[], from: readonly Vec[]) {
  const full = [...order, ...words.filter((word) => !order.includes(word))];
  for (let count = 0; count <= full.length; count++) if (rightCount(teach(from, full.slice(0, count))) === words.length) return count;
  return Infinity;
}
// The direction in which the dots spread most, so the piles sit left and right on the map.
export function mainAxis(dots: readonly Vec[]): Vec {
  const mean = [0, 1].map((d) => dots.reduce((sum, v) => sum + v[d]!, 0) / dots.length);
  let a = 0, b = 0, c = 0;
  for (const v of dots) { const x = v[0] - mean[0]!, y = v[1] - mean[1]!; a += x * x; b += x * y; c += y * y; }
  const angle = 0.5 * Math.atan2(2 * b, a - c);
  return [Math.cos(angle), Math.sin(angle)];
}
