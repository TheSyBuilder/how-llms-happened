# Lineage direction: shared contract

Started 22 December 2026. This file extends [`launch-redesign.md`](launch-redesign.md). Where the two
disagree, this one wins. Tokens, the game kit, budgets and progress storage are unchanged.

## What was wrong

The site is called a lineage and showed a list. Thirty-two games sat side by side with nothing
connecting them, so a visitor could finish ten and still not know why one idea led to the next. Each
chapter opened on a paragraph of text with the game below it, and wide screens left both sides empty.

## The change

1. **The home page draws the lineage.** A map of ideas, with time running along it and a handful of
   named threads. It replaces the single line of dots.
2. **Every chapter hands something on.** It opens with what it inherited and closes with the problem it
   left unsolved, which is the next chapter's opening.
3. **The game comes first.** On a wide screen the words sit beside the game. On a phone the game comes
   right after the title.

## `src/lib/lineage.ts` (client-safe, no imports beyond `chapter-meta`)

```ts
export type Thread = "predict" | "meaning" | "memory" | "attention" | "scale" | "people" | "inside";
export const threads: { id: Thread; label: string; question: string }[];

export type Link = {
  from: string;                  // chapter slug
  to: string;                    // chapter slug, later in time
  gave: string;                  // what was handed on, one plain sentence, at most 90 characters
  kind: "built-on" | "echo";     // built-on: the later paper cites or uses it. echo: our comparison only.
};
export const links: Link[];

export type Stop = {
  slug: string;
  threads: Thread[];             // first one is its home thread; more than one makes it an interchange
  leaves: string;                // the problem it left unsolved, one plain sentence, at most 120 characters
};
export const stops: Stop[];      // one per chapterMeta entry, same order

export function parentsOf(slug: string): Link[];
export function childrenOf(slug: string): Link[];
```

Rules, enforced by `tests/lineage.test.mjs`:

- Every chapter in `chapterMeta` has exactly one stop. Every link points forward in time.
- Every stop except the first has at least one parent. Every stop except the last has at least one child.
- `built-on` needs evidence: a relationship in `data/corpus.json`, the later paper's reference list, or
  the later paper saying it uses the method (LSTM trains with backpropagation). Anything else is an `echo`, and the interface draws and words the two differently.

| id | label | question |
|---|---|---|
| `predict` | Predict | What comes next? |
| `meaning` | Meaning | How can numbers stand for words? |
| `memory` | Memory | How long can it remember? |
| `attention` | Attention | Where should it look? |
| `scale` | Scale | What happens when it gets bigger? |
| `people` | People | How does it learn what we want? |
| `inside` | Inside | What is it doing in there? |

New chapters are being added in the same work stream. Code must read `chapterMeta`, `threads`, `links`
and `stops`. Never hard-code the number of chapters or a fixed position for a slug. `inside` may be
empty until its chapters land; empty threads are not drawn.

## Translations

This work stream writes English only. One pass at the end adds Chinese and Arabic for everything, so a
missing-translation failure in `tests/localization.test.mjs` is expected until then. Arabic follows the
`arabiya-engine` skill and the site's Arabic style sheet.

## Ownership

| Area | Files |
|---|---|
| Map and home | `src/lib/lineage.ts`, `src/pages/index.astro`, `src/components/home/*`, `src/styles/home.css`, `tests/lineage.test.mjs` |
| Chapter layout | `src/pages/chapters/[slug].astro`, `src/components/ChapterBrief.astro`, `src/components/ChapterEnd.astro`, a new `src/styles/chapter.css` |
