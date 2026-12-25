// Attention weights from Figure 3 of Bahdanau, Cho & Bengio (arXiv 1409.0473v7): RNNsearch-50, English to French.
// The figure is an 8-bit grey picture (0 black, 1 white), one square per weight. Each number here is the grey level at
// the middle of a square divided by 255, to two decimals. Rows add up to about 1, as softmax weights should.
export type Alignment = {
  en: string[];
  fr: string[];
  /** Rough English for each French word, shown once the word is written. */
  gloss: string[];
  weights: number[][];
  /** The French words the player predicts: from (inclusive) to (exclusive). The rest play on their own. */
  from: number; to: number;
  /** What a look shows, by row. */
  notes: Record<number, string>;
};
export const alignments: Alignment[] = [
  {
    en: ['The', 'agreement', 'on', 'the', 'European', 'Economic', 'Area', 'was', 'signed', 'in', 'August', '1992', '.', 'END'],
    fr: ['L’', 'accord', 'sur', 'la', 'zone', 'économique', 'européenne', 'a', 'été', 'signé', 'en', 'août', '1992', '.', 'END'],
    gloss: ['the', 'agreement', 'on', 'the', 'area', 'economic', 'European', 'has', 'been', 'signed', 'in', 'August', '1992', '.', 'END'],
    from: 3, to: 7,
    notes: {
      3: '“la” means “the”. The network also glanced at “Area”, the noun it belongs to.',
      4: 'Here the order flips. English says “European Economic Area”, but French starts with “zone”, the area. So the look jumped ahead.',
      5: 'Now it steps back one word, to “Economic”.',
      6: '“European” comes last in French. The network read those three words backwards, because it can look anywhere it likes.',
    },
    weights: [
      [.5, .14, .02, 0, 0, 0, .02, .02, .13, .04, .02, .02, .02, .04],
      [.02, .89, 0, 0, 0, 0, .04, 0, .02, 0, 0, 0, 0, 0],
      [.04, .07, .56, .01, .02, .02, .03, .07, .02, .01, .04, 0, 0, .08],
      [0, 0, 0, .61, .03, .07, .27, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, .02, .01, .25, .71, 0, .01, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, .21, .76, .02, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, .97, .02, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, .01, 0, .05, .04, .02, .6, .23, .01, 0, 0, 0, 0],
      [.01, .01, 0, 0, 0, 0, 0, .4, .52, .03, 0, 0, .01, 0],
      [.01, .06, 0, 0, 0, 0, 0, .01, .91, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, .02, .04, .07, .67, .14, .02, .01, .01],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .96, .02, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
      [.05, .02, .02, 0, .01, .02, .05, .13, .1, .16, .02, .02, .32, .04],
      [.05, 0, 0, 0, 0, 0, .01, .01, 0, .02, .07, .03, .11, .67],
    ],
  },
  {
    en: ['It', 'should', 'be', 'noted', 'that', 'the', 'marine', 'environment', 'is', 'the', 'least', 'known', 'of', 'environments', '.', 'END'],
    fr: ['Il', 'convient', 'de', 'noter', 'que', 'l’', 'environnement', 'marin', 'est', 'le', 'moins', 'connu', 'de', 'l’', 'environnement', '.', 'END'],
    gloss: ['it', 'is fitting', 'to', 'note', 'that', 'the', 'environment', 'marine', 'is', 'the', 'least', 'known', 'of', 'the', 'environment', '.', 'END'],
    from: 5, to: 8,
    notes: {
      5: '“l’” means “the”. The network also glanced ahead at the noun, “environment”.',
      6: 'Another flip. French puts the noun first, so the look skipped “marine”.',
      7: 'Then it went back for “marine”.',
    },
    weights: [
      [.36, .04, .06, .25, .05, .07, .03, .04, .01, .05, .01, 0, 0, 0, 0, .04],
      [.04, .9, .01, .06, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .02],
      [.23, .17, .05, .4, .05, 0, 0, 0, 0, .01, 0, 0, 0, 0, 0, .12],
      [.05, 0, .05, .91, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .01],
      [.35, .07, .01, .23, .22, .02, 0, .02, 0, .03, 0, 0, 0, 0, 0, .06],
      [.01, 0, 0, 0, .02, .67, .02, .25, .01, .02, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, .02, .07, .91, 0, 0, .01, 0, 0, .02, 0, 0],
      [0, 0, 0, 0, 0, .01, 1, .01, 0, 0, .01, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, .02, .02, .87, .01, .05, .02, 0, 0, .02, 0],
      [.01, 0, 0, .01, 0, 0, 0, .01, .02, .69, .2, .05, 0, .01, .01, 0],
      [0, 0, 0, 0, 0, 0, 0, .05, 0, .02, .52, .17, .01, .23, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .1, .87, .01, .05, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .02, .1, .31, .51, .04, .02],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .01, .07, .17, .75, .02, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .02, .02, 0, .96, .01, .01],
      [0, 0, 0, 0, 0, 0, .01, 0, .02, 0, .13, .08, .05, .09, .41, .23],
      [.02, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .01, 0, 0, .02, .95],
    ],
  },
  {
    en: ['"', 'This', 'will', 'change', 'my', 'future', 'with', 'my', 'family', ',', '"', 'the', 'man', 'said', '.', 'END'],
    fr: ['"', 'Cela', 'va', 'changer', 'mon', 'avenir', 'avec', 'ma', 'famille', '"', ',', 'a', 'dit', 'l’', 'homme', '.', 'END'],
    gloss: ['"', 'this', 'will', 'change', 'my', 'future', 'with', 'my', 'family', '"', ',', 'has', 'said', 'the', 'man', '.', 'END'],
    from: 13, to: 14,
    notes: { 13: 'It looked at “man” even more than at “the”. French has several words for “the”, and the next word decides which one fits.' },
    weights: [
      [.15, .23, .05, .09, .01, 0, .01, .02, 0, 0, .04, .09, .08, .02, .01, .16],
      [.01, .81, 0, .02, 0, 0, 0, 0, 0, 0, 0, .1, .02, 0, 0, .03],
      [0, 0, .17, .7, 0, .01, 0, 0, 0, 0, 0, 0, 0, .09, 0, .01],
      [.01, 0, .02, .93, 0, 0, .02, 0, 0, 0, 0, 0, 0, 0, 0, .01],
      [0, 0, .01, .02, .91, .02, .01, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, .02, .01, 0, .92, 0, 0, .04, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, .96, 0, .02, .01, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, .01, .02, .84, .11, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, .02, .02, 0, .01, .09, 0, .05, .39, .17, .01, .01, .2, 0, .01],
      [0, .07, 0, .01, 0, 0, 0, 0, 0, .13, .11, .31, .09, .22, .02, .02],
      [0, .01, 0, 0, 0, 0, 0, 0, 0, .02, .13, .49, .14, .2, 0, .01],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .15, .02, .15, .65, 0, .01],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .02, .32, .5, .04, .01, .07],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .98, .01, 0, 0],
      [0, 0, 0, .02, 0, 0, 0, 0, 0, .01, .07, .02, .05, .71, .02, .07],
      [0, .05, 0, 0, 0, 0, 0, 0, 0, 0, .05, .13, .07, .08, .07, .52],
    ],
  },
];
export const steps = alignments.reduce((sum, item) => sum + item.to - item.from, 0);
const best = alignments.reduce((sum, item) => sum + item.weights.slice(item.from, item.to).reduce((a, row) => a + Math.max(...row), 0), 0);
/** Average share of the look a perfect guesser catches, in percent. */
export const bestShare = Math.round(100 * best / steps);
export const share = (caught: number, count: number) => count ? Math.round(100 * caught / count) : 0;
export function lookStars(caught: number): 0 | 1 | 2 | 3 {
  const part = caught / best;
  return part >= .9 ? 3 : part >= .75 ? 2 : part >= .6 ? 1 : 0;
}
/** The words that took at least a twentieth of the look, heaviest first. */
export const heaviest = (item: Alignment, row: number) => item.weights[row]!.map((weight, i) => ({ weight, i })).filter(entry => entry.weight >= .05).sort((a, b) => b.weight - a.weight);
