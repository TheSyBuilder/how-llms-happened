// The last round of the 2003 chapter: words as points on a map, moved only by learning to predict the next word.
// The paper's equation without the hidden layer, y = b + W·C(word), a softmax over four next words, and plain gradient
// descent with weight decay on C and W but not on the bias, as in the paper. Starting points and settings are ours.
export type Point = [number, number];
export type Named = 'cat' | 'dog' | 'car';
export const nexts = ['sat', 'slept', 'stopped', 'rusted'] as const;
export type Next = typeof nexts[number];
export type DriftModel = { places: Record<Named, Point>; weights: Point[]; bias: number[] };
export const startModel = (): DriftModel => ({
  places: { cat: [.95, .3], dog: [-.95, .25], car: [-.65, -.65] },
  weights: [[.05, -.1], [-.1, .05], [.05, .05], [0, -.05]],
  bias: [0, 0, 0, 0],
});
export const driftRounds = 120, driftRate = .2, driftDecay = .1;
/** The four sentences that never change, plus the two the player gives dog. */
export const driftText = (forDog: readonly Next[]): [Named, Next][] => [['cat', 'sat'], ['cat', 'slept'], ['car', 'stopped'], ['car', 'rusted'], ...forDog.map((next): [Named, Next] => ['dog', next])];
export function nextChances(model: DriftModel, word: Named): number[] {
  const [x, y] = model.places[word];
  const powers = nexts.map((_, i) => Math.exp(model.bias[i]! + model.weights[i]![0] * x + model.weights[i]![1] * y));
  const total = powers.reduce((sum, p) => sum + p, 0);
  return powers.map(p => p / total);
}
/** One gradient step over every sentence. Nothing in it mentions which words are alike. */
export function driftStep(model: DriftModel, text: readonly [Named, Next][]): DriftModel {
  const places: Record<Named, Point> = { cat: [0, 0], dog: [0, 0], car: [0, 0] };
  const weights = nexts.map((): Point => [0, 0]), bias = [0, 0, 0, 0];
  for (const [word, next] of text) nextChances(model, word).forEach((p, i) => {
    const error = p - (nexts[i] === next ? 1 : 0);
    bias[i]! += error;
    for (const k of [0, 1] as const) { weights[i]![k] += error * model.places[word][k]; places[word][k] += error * model.weights[i]![k]; }
  });
  const move = (now: Point, slope: Point): Point => [now[0] - driftRate * (slope[0] + driftDecay * now[0]), now[1] - driftRate * (slope[1] + driftDecay * now[1])];
  return {
    places: { cat: move(model.places.cat, places.cat), dog: move(model.places.dog, places.dog), car: move(model.places.car, places.car) },
    weights: model.weights.map((row, i) => move(row, weights[i]!)),
    bias: model.bias.map((b, i) => b - driftRate * bias[i]!),
  };
}
/** Every position on the way, first to last. */
export function drift(forDog: readonly Next[]): DriftModel[] {
  const text = driftText(forDog), path = [startModel()];
  for (let i = 0; i < driftRounds; i++) path.push(driftStep(path.at(-1)!, text));
  return path;
}
export const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function landing(model: DriftModel): 'cat' | 'car' | 'between' {
  const cat = apart(model.places.dog, model.places.cat), car = apart(model.places.dog, model.places.car);
  return cat < car / 3 ? 'cat' : car < cat / 3 ? 'car' : 'between';
}
