// One drawn picture, cut into 4 × 4 patches, and three questions about it.
// The clues are hand-written. The weights are computed from them: a dot product with the question, then softmax.
export const GRID = 4, CLUES = ["bird", "digit", "sail", "animal", "dog", "lamp", "sky", "water", "sand"] as const;
export type Clue = typeof CLUES[number];
export type Patch = { shows: string; clues: Partial<Record<Clue, number>> };
export const patches: Patch[] = [
  { shows: "a bird", clues: { bird: 1, animal: .4, sky: 1 } },
  { shows: "a cloud", clues: { bird: .2, sky: 1 } },
  { shows: "a bird", clues: { bird: 1, animal: .4, sky: 1 } },
  { shows: "a lighthouse lamp", clues: { lamp: 1, sky: 1 } },
  { shows: "a sail with a number", clues: { digit: 1, sail: 1, sky: .4 } },
  { shows: "a bird", clues: { bird: 1, animal: .4, sky: 1 } },
  { shows: "empty sky", clues: { sky: 1 } },
  { shows: "the lighthouse tower", clues: { sky: .6 } },
  { shows: "the hull of a boat", clues: { sail: .5, water: 1 } },
  { shows: "waves", clues: { water: 1 } },
  { shows: "a buoy with a number", clues: { digit: 1, water: 1 } },
  { shows: "rocks and a door", clues: { water: .6 } },
  { shows: "a dog", clues: { animal: 1, dog: 1, sand: 1 } },
  { shows: "bare sand", clues: { sand: 1 } },
  { shows: "a crab", clues: { animal: 1, sand: 1 } },
  { shows: "a bucket", clues: { sand: 1 } },
];
export type Question = { words: string[]; looksFor: Partial<Record<Clue, number>>; needs: number[]; answer: string };
export const questions: Question[] = [
  { words: ["What", "number", "is", "on", "the", "sail", "?"], looksFor: { digit: 3, sail: 3 }, needs: [4], answer: "Seven." },
  { words: ["How", "many", "birds", "are", "there", "?"], looksFor: { bird: 5 }, needs: [0, 2, 5], answer: "Three." },
  { words: ["What", "is", "the", "dog", "looking", "at", "?"], looksFor: { animal: 4, dog: .8, sand: 1.5 }, needs: [12, 14], answer: "A crab." },
];
export const NEEDED = questions.reduce((sum, q) => sum + q.needs.length, 0);
export function weights(question: Pick<Question, "looksFor">) {
  const scores = patches.map(p => CLUES.reduce((sum, clue) => sum + (question.looksFor[clue] ?? 0) * (p.clues[clue] ?? 0), 0));
  const powers = scores.map(Math.exp), total = powers.reduce((a, b) => a + b, 0);
  return powers.map(power => power / total);
}
export const foundIn = (question: Question, picked: number[]) => question.needs.filter(patch => picked.includes(patch)).length;
export const extrasIn = (question: Question, picked: number[]) => picked.filter(patch => !question.needs.includes(patch)).length;
/** One point for each patch the question needs, less one for each it does not, so picking everything earns nothing. */
export const pointsIn = (question: Question, picked: number[]) => Math.max(0, foundIn(question, picked) - extrasIn(question, picked));
/** One line about how this player did. */
export function visionDetail(missed: number, extra: number): string {
  if (missed && extra) return `You missed ${missed} of the ${NEEDED} patches, and picked ${extra} that no question needed.`;
  if (missed) return `You missed ${missed} of the ${NEEDED} patches, and picked none by mistake.`;
  if (extra) return `You found all ${NEEDED} patches, and picked ${extra} that the questions did not need.`;
  return "You picked exactly the patches each question needed, and nothing else.";
}
export const patchStars = (found: number): 0 | 1 | 2 | 3 => found >= NEEDED ? 3 : found === NEEDED - 1 ? 2 : found >= 3 ? 1 : 0;
