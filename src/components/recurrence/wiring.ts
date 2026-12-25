export type Wiring = 'chain' | 'conv' | 'attention';
export const words = ['Keys', 'that', 'the', 'driver', 'of', 'the', 'red', 'bus', 'left', 'on', 'a', 'seat', 'last', 'night', 'were', 'lost'];
export const size = words.length;
/** One layer is a set of distances. Every word reads the word that many places back, so all words share the pattern. */
export type Layer = number[];
export const budget = 66;
export const maxLayers = 5;
export const wiresIn = (layer: Layer) => layer.reduce((sum, distance) => sum + size - distance, 0);
export const wiresOf = (layers: Layer[]) => layers.reduce((sum, layer) => sum + wiresIn(layer), 0);

/** Positions word `from` has reached after each layer, starting with itself. Every word also keeps its own signal. */
export function spread(layers: Layer[], from = 0): boolean[][] {
  const rows = [words.map((_, i) => i === from)];
  for (const layer of layers) {
    const before = rows[rows.length - 1]!;
    rows.push(before.map((lit, i) => lit || layer.some(distance => before[i - distance])));
  }
  return rows;
}
/** Words whose signal never gets to the last word. */
export const unheard = (layers: Layer[]) => words.map((_, i) => i).filter(i => !spread(layers, i).at(-1)![size - 1]);
export const buildWorks = (layers: Layer[]) => layers.length > 0 && wiresOf(layers) <= budget && unheard(layers).length === 0;
/** Two layers is the fewest that 66 wires can do. */
export const buildPoints = (steps: number) => steps <= 2 ? 3 : steps === 3 ? 2 : 1;

export const designs: { id: Wiring; name: string; layers: Layer[]; steps: number; wires: number }[] = [
  { id: 'chain', name: 'Recurrent chain', layers: [], steps: size - 1, wires: size - 1 },
  { id: 'conv', name: 'Widening convolution', layers: [[1], [2], [4], [8]], steps: 4, wires: wiresOf([[1], [2], [4], [8]]) },
  { id: 'attention', name: 'All-pairs attention', layers: [Array.from({ length: size - 1 }, (_, i) => i + 1)], steps: 1, wires: (size * (size - 1)) / 2 },
];

// Work per layer from Table 1 of "Attention Is All You Need", with 512 numbers per word and windows three words wide.
export const d = 512;
export const window = 3;
/** Steps in a row, and multiplications in total, to carry a signal across `n` words. */
export function cost(wiring: 'chain' | 'conv', n: number) {
  const steps = wiring === 'chain' ? n - 1 : Math.ceil(Math.log2(n));
  return { steps, work: wiring === 'chain' ? steps * d * d : steps * window * n * d * d };
}
const million = (n: number) => Math.round(n / 1e6);
export type Bet = { ask: string; options: string[]; answer: number; why: string; bars: string; rows: [name: string, value: number][] };
const steps = (n: number): Bet['rows'] => [['Recurrent chain', cost('chain', n).steps], ['Widening convolution', cost('conv', n).steps]];
/** Three bets on the chain against the convolution, then the race the ConvS2S paper ran (Table 3: 3,028 s and 327 s). */
export const bets: Bet[] = [
  { ask: 'Now the sentence is 64 words long. Which design finishes first?', options: ['Recurrent chain', 'Widening convolution'], answer: 1,
    why: 'The chain has to wait 63 times, once for each word after the first. The convolution needs only 6 layers, because each one doubles how far it reaches.', bars: 'Steps for 64 words', rows: steps(64) },
  { ask: 'The sentence doubles to 128 words. How many more layers does the convolution need?', options: ['64 more', '6 more', '1 more'], answer: 2,
    why: 'Each layer doubles the reach, so one more layer covers twice the words. The chain has to wait 64 more times.', bars: 'Steps for 128 words', rows: steps(128) },
  { ask: 'Which design does more multiplying in total?', options: ['Recurrent chain', 'Widening convolution'], answer: 1,
    why: 'The convolution does about 21 times more, but side by side, all words together. The chain does less and still finishes last. The waiting was the problem, not the work.', bars: 'Million multiplications for 128 words', rows: [['Recurrent chain', million(cost('chain', 128).work)], ['Widening convolution', million(cost('conv', 128).work)]] },
  { ask: 'In 2017 a real convolution, ConvS2S, translated 6,003 sentences. How did it do against Google’s recurrent translator?', options: ['Twice as slow', 'About the same', 'Nine times faster'], answer: 2,
    why: 'It was about nine times faster, on a graphics card the paper calls inferior to Google’s. It also scored higher for translation quality.', bars: 'Seconds to translate 6,003 sentences', rows: [['Google’s recurrent translator', 3028], ['ConvS2S', 327]] },
];
export const maxPoints = 3 + bets.length;
export const wiringStars = (points: number): 0 | 1 | 2 | 3 => points >= maxPoints ? 3 : points >= 6 ? 2 : points >= 4 ? 1 : 0;
