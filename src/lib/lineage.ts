// Client-safe: how the chapters connect. Threads, stations and links for the home map and the chapter pages.
// Contract and rules: docs/lineage-direction.md, enforced by tests/lineage.test.mjs. No imports, no corpus.
export type Thread = "predict" | "meaning" | "memory" | "attention" | "scale" | "people" | "inside";
export const threads: { id: Thread; label: string; question: string }[] = [
  { id: "predict", label: "Predict", question: "What comes next?" },
  { id: "meaning", label: "Meaning", question: "How can numbers stand for words?" },
  { id: "memory", label: "Memory", question: "How long can it remember?" },
  { id: "attention", label: "Attention", question: "Where should it look?" },
  { id: "scale", label: "Scale", question: "What happens when it gets bigger?" },
  { id: "people", label: "People", question: "How does it learn what we want?" },
  { id: "inside", label: "Inside", question: "What is it doing in there?" },
];

export type Link = {
  from: string;
  to: string; // later in time than `from`
  gave: string; // what was handed on, one plain sentence, at most 90 characters
  kind: "built-on" | "echo"; // built-on: the later paper cites or uses it. echo: our comparison only.
};
// The comment on a built-on link says where the evidence is: "corpus" is a relationship in data/corpus.json,
// "refs" is the later paper's own reference list. A chapter counts through any paper it covers.
export const links: Link[] = [
  { from: "next-letter", to: "zero-counts", kind: "echo", gave: "Letters can be counted, and the counts say what usually follows." },
  { from: "next-letter", to: "eliza", kind: "echo", gave: "Text can be handled as symbols, without asking what any of it means." },
  // The corpus records a shared mechanism, but the 1975 paper does not cite Shannon or Markov.
  { from: "next-letter", to: "speech", kind: "echo", gave: "What just came before makes some next symbols likelier than others." },
  { from: "zero-counts", to: "speech", kind: "echo", gave: "Something never seen still deserves a small chance, not a flat zero." },
  { from: "speech", to: "backpropagation", kind: "echo", gave: "A model’s numbers can be fitted to examples instead of set by hand." },
  { from: "speech", to: "elman", kind: "echo", gave: "The words already heard help to guess the next one." },
  // Every later chapter trains with it. These papers cite it (refs) or spell out the backward pass (text).
  { from: "backpropagation", to: "elman", kind: "built-on", gave: "The rule that adjusts its weights after every wrong guess." }, // refs: the authors’ longer 1986 account
  { from: "backpropagation", to: "lstm", kind: "built-on", gave: "Errors sent backwards, which fade over long gaps unless protected." }, // text: section 3 and appendix A.1
  { from: "backpropagation", to: "neural-language-model", kind: "built-on", gave: "One error signal that trains the network and its word vectors together." }, // text: section 3.2, algorithm 1
  { from: "backpropagation", to: "rnn-language-model", kind: "built-on", gave: "The standard training rule, run after every word." }, // text: section 2
  { from: "backpropagation", to: "word-vectors", kind: "built-on", gave: "The training rule for all of its models." }, // refs [26]
  { from: "backpropagation", to: "sequence-to-sequence", kind: "built-on", gave: "A way to train two joined networks as if they were one." }, // refs [28]
  { from: "elman", to: "lstm", kind: "built-on", gave: "A network that feeds its last state into the next step." }, // corpus
  { from: "zero-counts", to: "neural-language-model", kind: "built-on", gave: "Word counts that cope with unseen phrases, and a score to beat." }, // refs: Katz 1987
  { from: "speech", to: "neural-language-model", kind: "built-on", gave: "A blended count model, used both as a rival and as a partner." }, // corpus: Jelinek & Mercer 1980
  { from: "elman", to: "neural-language-model", kind: "built-on", gave: "A network can learn its own pattern of numbers for each word." }, // corpus
  { from: "elman", to: "rnn-language-model", kind: "built-on", gave: "The recurrent network itself, now guessing real words." }, // corpus
  { from: "neural-language-model", to: "rnn-language-model", kind: "built-on", gave: "A network that predicts the next word, but only from a fixed window." }, // corpus
  { from: "neural-language-model", to: "word-vectors", kind: "built-on", gave: "Word vectors learned while predicting, though slow to train." }, // refs [1]
  { from: "lstm", to: "graves", kind: "built-on", gave: "A memory cell that can hold a clue across many steps." }, // corpus
  // Graves cites Mikolov's thesis and a later report, not the 2010 paper.
  { from: "rnn-language-model", to: "graves", kind: "echo", gave: "One network can keep reading and keep guessing what comes next." },
  { from: "lstm", to: "sequence-to-sequence", kind: "built-on", gave: "A memory cell that lasts for a whole sentence." }, // corpus
  { from: "graves", to: "sequence-to-sequence", kind: "built-on", gave: "The version of the LSTM that both of its networks use." }, // corpus
  { from: "graves", to: "attention", kind: "built-on", gave: "A way to line up output with input, though it could only move forward." }, // corpus
  { from: "sequence-to-sequence", to: "attention", kind: "built-on", gave: "One network reads, another writes, and a single summary joins them." }, // corpus
  { from: "word-vectors", to: "tokens", kind: "echo", gave: "Every entry in the word list gets its own learned vector." },
  { from: "attention", to: "tokens", kind: "built-on", gave: "The translator it improves, which was stuck with a fixed word list." }, // refs: Bahdanau et al. 2015
  { from: "attention", to: "drop-recurrence", kind: "built-on", gave: "Looking back at the source, now done in every layer that writes." }, // corpus
  { from: "graves", to: "transformer", kind: "built-on", gave: "Writing by feeding each new piece back in as input." }, // refs [10]
  { from: "attention", to: "transformer", kind: "built-on", gave: "A weighted look at other words, here made the main operation." }, // refs [2]
  { from: "tokens", to: "transformer", kind: "built-on", gave: "Word pieces, so a short vocabulary can still spell any name." }, // refs [31]
  { from: "drop-recurrence", to: "transformer", kind: "built-on", gave: "A translator that trains without stepping through words one by one." }, // corpus
  { from: "transformer", to: "pretraining", kind: "built-on", gave: "The half that writes, reading left to right." }, // corpus
  { from: "transformer", to: "bert", kind: "built-on", gave: "The half that reads, where every word can look both ways." }, // corpus
  { from: "pretraining", to: "bert", kind: "built-on", gave: "Read plain text first, then adapt the same network to a task." }, // corpus
  { from: "pretraining", to: "gpt-2", kind: "built-on", gave: "Nearly the same design, made more than ten times larger." }, // corpus
  { from: "gpt-2", to: "scaling-laws", kind: "built-on", gave: "The kind of model and web text that the experiments scale up." }, // refs: Radford et al. 2019
  { from: "attention", to: "retrieval", kind: "echo", gave: "Look back at the source when you need it, instead of memorising it." },
  { from: "bert", to: "retrieval", kind: "built-on", gave: "Readers that turn a question and a passage into numbers to compare." }, // corpus
  { from: "gpt-2", to: "gpt-3", kind: "built-on", gave: "The same design, and the habit of posing a task as text to continue." }, // corpus
  { from: "scaling-laws", to: "gpt-3", kind: "built-on", gave: "Curves that favoured spending most of a bigger budget on model size." }, // corpus
  { from: "scaling-laws", to: "mixture-of-experts", kind: "built-on", gave: "Bigger models kept doing better, if you could pay to run them." }, // corpus
  // CLIP cites word2vec's follow-up paper (Mikolov et al., NeurIPS 2013), not the one in that chapter.
  { from: "word-vectors", to: "clip", kind: "echo", gave: "Meaning can be a place, so things that belong together sit close." },
  { from: "transformer", to: "clip", kind: "built-on", gave: "The network that reads its captions." }, // refs: Vaswani et al. 2017
  { from: "eliza", to: "human-feedback", kind: "echo", gave: "People judge a reply by how it reads, whatever produced it." },
  { from: "gpt-3", to: "human-feedback", kind: "built-on", gave: "The large text predictor that its training starts from." }, // corpus
  { from: "gpt-3", to: "chain-of-thought", kind: "built-on", gave: "Examples in the prompt can steer a model without retraining it." }, // refs: Brown et al. 2020
  { from: "scaling-laws", to: "chinchilla", kind: "built-on", gave: "A rule for splitting the budget, which it tests and disputes." }, // corpus
  { from: "gpt-3", to: "induction-heads", kind: "built-on", gave: "A frozen model can pick up a pattern from its prompt, with no account of how." }, // refs: Brown et al. 2020
  { from: "attention", to: "induction-heads", kind: "built-on", gave: "A weighted look back at earlier words, and a pattern you can inspect." }, // refs: Bahdanau et al. 2014
  { from: "transformer", to: "induction-heads", kind: "built-on", gave: "The network being taken apart, built from layers of attention heads." }, // refs: Vaswani et al. 2017 in Elhage et al. 2021
  { from: "induction-heads", to: "open-models", kind: "echo", gave: "A claim about what happens inside, which open weights let outsiders test." },
  { from: "retrieval", to: "tools-and-agents", kind: "built-on", gave: "Outside text can fill gaps in what a model knows." }, // refs: Lewis et al. 2020 in ReAct, Guu et al. 2020 in Toolformer
  { from: "chain-of-thought", to: "tools-and-agents", kind: "built-on", gave: "Thinking in written steps, which it mixes with actions." }, // refs: Wei et al. 2022
  { from: "eliza", to: "chatgpt", kind: "echo", gave: "A typed chat can make people feel understood." },
  { from: "human-feedback", to: "chatgpt", kind: "built-on", gave: "Example answers and ranked replies, now used for conversation." }, // launch post: "a sibling model to InstructGPT"
  { from: "gpt-3", to: "open-models", kind: "built-on", gave: "A 175-billion-parameter model, kept behind an API, to measure against." }, // corpus
  { from: "chinchilla", to: "open-models", kind: "built-on", gave: "A smaller model can keep up if it reads far more text." }, // corpus, refs: Hoffmann et al. 2022
  // The GPT-4 report does not cite CLIP or say how its picture input works.
  { from: "clip", to: "gpt-4", kind: "echo", gave: "Pictures and words can be handled by one trained system." },
  { from: "gpt-3", to: "gpt-4", kind: "built-on", gave: "A Transformer trained to continue text, prompted with a few examples." }, // refs [1]
  { from: "chatgpt", to: "gpt-4", kind: "built-on", gave: "Real questions from its users, used to compare answers." }, // refs [64]
  { from: "human-feedback", to: "dpo", kind: "built-on", gave: "Ranked pairs of answers, and a longer recipe to simplify." }, // corpus
  { from: "chain-of-thought", to: "reasoning", kind: "built-on", gave: "Writing out the steps helps with problems that have several parts." }, // refs (R1 v2): Wei et al. 2022
  { from: "dpo", to: "reasoning", kind: "built-on", gave: "Learning from preferred answers, the usual recipe it tries to go beyond." }, // refs (R1 v2): Rafailov et al. 2023
  { from: "induction-heads", to: "features", kind: "built-on", gave: "A small transformer can be taken apart and explained, piece by piece." }, // refs: Olsson et al. 2022 in Elhage et al. 2022, Elhage et al. 2021 in Bricken et al. 2023
  // The feature papers cite Mikolov et al. 2013 on "Linguistic Regularities", not the word2vec paper this chapter covers.
  { from: "word-vectors", to: "features", kind: "echo", gave: "A direction in a list of numbers can carry a meaning." },
  { from: "transformer", to: "now", kind: "built-on", gave: "Attention, whose stored notes are now the thing to shrink." }, // refs: DeepSeek-V4, FlashAttention, Mamba
  // DeepSeek-V4.1-Flash is a mixture of experts, but it cites other papers for it than the ones in that chapter.
  { from: "mixture-of-experts", to: "now", kind: "echo", gave: "Only a few experts work on each piece of text." },
  { from: "features", to: "now", kind: "echo", gave: "Some ideas inside a model can be named, and turned up or down." },
  { from: "tools-and-agents", to: "now", kind: "echo", gave: "A model that acts, reads the result and acts again." },
  { from: "open-models", to: "now", kind: "echo", gave: "Weights that other people can download and run." },
  { from: "gpt-4", to: "now", kind: "echo", gave: "Pictures and words can go into the same question." },
  { from: "reasoning", to: "now", kind: "echo", gave: "Hard questions can get more effort than easy ones." },
];

export type Stop = {
  slug: string;
  short?: string; // name on the map, at most 14 characters; without one the map uses the chapter title
  threads: Thread[]; // the first is the home thread; more than one makes the station an interchange
  leaves: string; // the problem it left unsolved, one plain sentence, at most 120 characters
  answer?: string; // the chapter that takes that problem up, named only when it is not simply the next one
};
// One per chapterMeta entry, in the same order. `answer` says where the problem comes up again in this story. It is
// a reading aid, not a claim that the later paper worked from the earlier one; only a built-on link says that.
export const stops: Stop[] = [
  { slug: "next-letter", short: "Next letter", threads: ["predict"], leaves: "Some letter pairs never turn up in the sample, and a plain count calls them impossible." },
  { slug: "zero-counts", short: "Zero counts", threads: ["predict"], leaves: "Unseen words now get a chance, but nothing says which words are alike.", answer: "neural-language-model" },
  { slug: "eliza", short: "ELIZA", threads: ["people"], leaves: "It only rearranges what you typed, and it learns nothing from the conversation." },
  { slug: "speech", short: "Speech", threads: ["predict"], leaves: "It looks back only a word or two, so an earlier clue is lost.", answer: "elman" },
  { slug: "backpropagation", short: "Backprop", threads: ["meaning"], leaves: "It learns from a fixed set of inputs, but language arrives one word after another." },
  { slug: "elman", short: "Elman", threads: ["memory"], leaves: "Learning weakens over long gaps, so clues from far back are hard to pick up." },
  { slug: "lstm", short: "LSTM", threads: ["memory"], leaves: "It remembers for longer, but it still has to read one step at a time.", answer: "drop-recurrence" },
  { slug: "neural-language-model", short: "Neural model", threads: ["predict", "meaning"], leaves: "It reads through a fixed window, so anything earlier is gone." },
  { slug: "rnn-language-model", short: "RNN model", threads: ["predict", "memory"], leaves: "Older words still fade, and it has only been asked to score text, not to write it.", answer: "graves" },
  { slug: "word-vectors", short: "Word vectors", threads: ["meaning"], leaves: "A word it never met gets no vector at all.", answer: "tokens" },
  { slug: "graves", short: "Graves", threads: ["predict", "memory"], leaves: "The text looks right up close, but nothing tells the network what to write about." },
  { slug: "sequence-to-sequence", short: "Seq2seq", threads: ["memory"], leaves: "A whole sentence has to squeeze into one summary of fixed size." },
  { slug: "attention", short: "Attention", threads: ["attention", "memory"], leaves: "The network underneath still reads one word at a time, which slows training.", answer: "drop-recurrence" },
  { slug: "tokens", short: "Tokens", threads: ["meaning"], leaves: "Pieces can spell any word, but their meaning still depends on the words around them.", answer: "transformer" },
  { slug: "drop-recurrence", short: "No RNNs", threads: ["attention"], leaves: "A window sees only nearby words, so distant ones meet after several layers." },
  { slug: "transformer", short: "Transformer", threads: ["attention", "predict"], leaves: "It learned translation from paired sentences, and most tasks have far fewer examples." },
  { slug: "pretraining", short: "GPT", threads: ["predict"], leaves: "It reads only left to right, and each new task still needs another round of training." },
  { slug: "bert", short: "BERT", threads: ["attention"], leaves: "It fills gaps well, but it is not built to write, and each task still needs labelled examples." },
  { slug: "gpt-2", short: "GPT-2", threads: ["predict"], leaves: "It attempts tasks it was never trained for, and often gets them wrong.", answer: "gpt-3" },
  { slug: "scaling-laws", short: "Scaling laws", threads: ["scale"], leaves: "The curves predict error, not usefulness, and their rule for splitting a budget gives too little to text.", answer: "chinchilla" },
  { slug: "retrieval", short: "Look it up", threads: ["attention"], leaves: "It trusts whatever page it finds, even a wrong one." },
  { slug: "gpt-3", short: "GPT-3", threads: ["scale", "predict"], leaves: "It continues your text, which is not the same as doing what you asked.", answer: "human-feedback" },
  { slug: "mixture-of-experts", short: "Experts", threads: ["scale"], leaves: "Every expert still has to sit in memory, even when most of them are idle." },
  { slug: "clip", short: "CLIP", threads: ["meaning", "scale"], leaves: "It can pick the caption that fits a picture, but it cannot write one, and it counts badly.", answer: "gpt-4" },
  { slug: "human-feedback", short: "Human feedback", threads: ["people"], leaves: "It learns what raters prefer, and a pleasing answer can still be false.", answer: "reasoning" },
  { slug: "chain-of-thought", short: "Step by step", threads: ["predict"], leaves: "A written step can be wrong, and nothing outside the model checks it.", answer: "tools-and-agents" },
  { slug: "induction-heads", short: "Looking inside", threads: ["inside", "attention"], leaves: "In large models the evidence is only a correlation, and most of the network is still unexplained.", answer: "features" },
  { slug: "chinchilla", short: "Chinchilla", threads: ["scale"], leaves: "It says how to spend a training budget, but its own weights stayed private.", answer: "open-models" },
  { slug: "tools-and-agents", short: "Tools", threads: ["predict"], leaves: "One bad step can send all the later ones off course.", answer: "reasoning" },
  { slug: "chatgpt", short: "ChatGPT", threads: ["people"], leaves: "It can sound sure and be wrong, and it can only read what you type.", answer: "gpt-4" },
  { slug: "open-models", short: "Open models", threads: ["scale"], leaves: "Anyone with the weights can run it, but a raw model still has to be taught to help.", answer: "dpo" },
  { slug: "gpt-4", short: "GPT-4", threads: ["scale"], leaves: "It can misread a picture with confidence, and the report does not say how it was built." },
  { slug: "dpo", short: "DPO", threads: ["people"], leaves: "Copying which answer people like does not teach a model to work through a hard problem.", answer: "reasoning" },
  { slug: "features", short: "Ideas inside", threads: ["inside", "meaning"], leaves: "It finds millions of ideas inside a model, and nobody knows how many it missed." },
  { slug: "reasoning", short: "Reasoning", threads: ["predict"], leaves: "Longer thinking costs more and still does not guarantee a right answer." },
  { slug: "now", short: "Now", threads: ["attention", "predict", "scale"], leaves: "Models still make mistakes, and nobody can fully explain what happens inside them." },
];

export function parentsOf(slug: string): Link[] {
  return links.filter((link) => link.to === slug);
}
export function childrenOf(slug: string): Link[] {
  return links.filter((link) => link.from === slug);
}
