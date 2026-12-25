// URLs of the retired atlas, journey and reference pages. The pages under src/pages/journeys and
// src/pages/reference only redirect; these frozen lists keep every old URL alive.
const stages = {
  smoothing: ["good-1953", "katz-1987", "kneser-ney-1995", "chen-goodman-1998"],
  "recurrent-memory": [
    "elman-1988-1990",
    "hochreiter-schmidhuber-1995-1997",
    "gers-1999-2000",
    "gers-2002",
    "mikolov-2010",
    "sundermeyer-2012",
  ],
  "encoder-decoder-alignment": ["cho-2014", "sutskever-2014", "bahdanau-2014-2015", "luong-2015"],
};

const referenceWorkIds = [
  "good-1953-population-frequencies",
  "katz-1987-sparse-data",
  "kneser-ney-1995-improved-backing-off",
  "chen-goodman-1998-empirical-smoothing",
  "elman-1988-finding-structure-in-time",
  "hochreiter-schmidhuber-1995-long-short-term-memory",
  "gers-schmidhuber-cummins-1999-learning-to-forget",
  "gers-schraudolph-schmidhuber-2002-precise-timing",
  "mikolov-2010-recurrent-neural-language-model",
  "sundermeyer-2012-lstm-language-model",
  "bengio-2000-neural-probabilistic-language-model",
  "cho-2014-rnn-encoder-decoder",
  "sutskever-vinyals-le-2014-sequence-to-sequence",
  "bahdanau-cho-bengio-2014-neural-machine-translation",
  "luong-pham-manning-2015-effective-attention-nmt",
  "graves-2013-generating-sequences-recurrent-neural-networks",
];

export const legacyStagePaths = (journey: keyof typeof stages) =>
  stages[journey].flatMap((stage) => ["beginner", "expert"].map((mode) => ({ params: { mode, stage } })));

export const legacyWorkPaths = () => referenceWorkIds.map((workId) => ({ params: { workId } }));
