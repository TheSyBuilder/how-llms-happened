// The restaurant world: a menu search, a calculator and a waiter who takes the answer. All invented.
export const PRICE = 4300, OTHER_PRICE = 3900, GUESS_PRICE = 3500, SECOND_GUESS = 4000, RATE = 150, ROUGH_RATE = 100, SERVICE = 1.1, MAX_STEPS = 10, LEAST = 6;
export type State = { sets: number; branches: boolean; price: number | null; yen: number | null; rate: number | null; usd: number | null; slip: Slip | null };
export type Slip = "branch" | "guess" | "service" | "rate";
export type Entry = { thought?: string; action: string; seen: string };
export type Move = { id: string; thought: string; action: string; seen: string; next: State; done?: boolean };
const money = (n: number) => `$${n.toFixed(2)}`, yenText = (n: number) => `¥${n.toLocaleString("en-US")}`;
export const correctYen = (sets: number) => Math.round(sets * PRICE * SERVICE);
export const correctUsd = (sets: number) => Math.round(correctYen(sets) / RATE * 100) / 100;
export const actOnlyUsd = (sets: number) => Math.round(sets * PRICE / RATE * 100) / 100;
export const start = (sets: number): State => ({ sets, branches: false, price: null, yen: null, rate: null, usd: null, slip: null });

const branchesSeen = "3 branches: Shinjuku, Ginza, Osaka. Each has its own prices.";
const menuSeen = (price: number) => `Set dinner ${yenText(price)}. 10% service is added to the bill.`;
const complaint: Record<Slip, string> = {
  branch: "Not accepted. The waiter points at “Ginza” on your receipt.",
  guess: "Not accepted. The waiter points at the price on the menu.",
  service: "Not accepted. The waiter points at “10% service”.",
  rate: "Not accepted. The waiter points at today’s exchange rate.",
};

// What is wrong with the amounts worked out so far, if anything.
export function slipOf(s: State): Slip | null {
  if (s.price === GUESS_PRICE || s.price === SECOND_GUESS) return "guess";
  if (s.price === OTHER_PRICE) return "branch";
  if (s.yen !== null && s.price !== null && s.yen !== Math.round(s.sets * s.price * SERVICE)) return "service";
  if (s.usd !== null && s.rate === null) return "rate";
  return null;
}

// The thoughts on offer. The useful next one is always among them, next to plausible slips.
export function moves(s: State): Move[] {
  const q = s.sets, out: Move[] = [];
  const add = (id: string, thought: string, action: string, seen: string, change: Partial<State>, done = false) => out.push({ id, thought, action, seen, next: { ...s, slip: null, ...change }, ...(done ? { done } : {}) });
  const priced = s.price !== null && !(s.slip === "guess" || s.slip === "branch");
  if (!priced) {
    if (!s.branches) {
      add("search", "I don’t know the price of a set. I need to look it up.", "Search[Sushi Kanda set dinner price]", branchesSeen, { branches: true });
      if (s.price === null) add("guess", "A set is probably about ¥3,500. I can start adding up.", `Calculate[${q} × 3,500]`, yenText(q * GUESS_PRICE), { price: GUESS_PRICE, yen: q * GUESS_PRICE });
      if (s.rate === null) add("rate", "The answer has to be in dollars. I need today’s rate.", "Search[yen to dollar rate today]", `¥${RATE} to the dollar.`, { rate: RATE });
      // A new guess replaces the old total, so no old dollar amount can be handed in again.
      const again = s.price === GUESS_PRICE ? SECOND_GUESS : GUESS_PRICE;
      if (out.length < 2) add("another", `My guess was off. A set may be ${yenText(again)}.`, `Calculate[${q} × ${again.toLocaleString("en-US")}]`, yenText(q * again), { price: again, yen: q * again, usd: null });
    } else {
      add("ginza", "Prices differ by branch. This dinner was in Ginza.", "Search[Sushi Kanda Ginza menu]", menuSeen(PRICE), { price: PRICE, yen: null, usd: null });
      add("again", "That gave no price. I should run the same search again.", "Search[Sushi Kanda set dinner price]", branchesSeen, {});
      if (s.price === null) add("first", "Shinjuku comes first on the list, so I will open its menu.", "Search[Sushi Kanda Shinjuku menu]", menuSeen(OTHER_PRICE), { price: OTHER_PRICE });
    }
    return out;
  }
  const price = s.price!, full = Math.round(q * price * SERVICE), bare = q * price;
  if (s.yen === null || s.slip === "service") {
    add("total", `${q} sets, and the menu says 10% service goes on top.`, `Calculate[${q} × ${price.toLocaleString("en-US")} × 1.10]`, yenText(full), { yen: full, usd: null });
    if (s.slip !== "service") add("bare", `I have the price, so the bill is ${q} sets.`, `Calculate[${q} × ${price.toLocaleString("en-US")}]`, yenText(bare), { yen: bare });
    if (s.rate === null) add("rate", "The answer has to be in dollars. I need today’s rate.", "Search[yen to dollar rate today]", `¥${RATE} to the dollar.`, { rate: RATE });
    else add("search", "I should check the price again before adding up.", "Search[Sushi Kanda Ginza menu]", menuSeen(PRICE), { price: PRICE });
    return out;
  }
  if (s.usd === null || s.slip === "rate") {
    if (s.rate === null) {
      add("rate", "I have yen and the task asks for dollars. I need today’s rate.", "Search[yen to dollar rate today]", `¥${RATE} to the dollar.`, { rate: RATE, usd: null });
      if (s.slip !== "rate") add("rough", "A dollar is about ¥100, so I can divide now.", `Calculate[${s.yen.toLocaleString("en-US")} ÷ ${ROUGH_RATE}]`, money(s.yen / ROUGH_RATE), { usd: Math.round(s.yen) / ROUGH_RATE });
    } else {
      const usd = Math.round(s.yen / RATE * 100) / 100;
      add("divide", `${yenText(RATE)} buys one dollar, so I divide.`, `Calculate[${s.yen.toLocaleString("en-US")} ÷ ${RATE}]`, money(usd), { usd });
      add("times", "Changing money means multiplying by the rate.", `Calculate[${s.yen.toLocaleString("en-US")} × ${RATE}]`, (s.yen * RATE).toLocaleString("en-US"), {});
    }
    add("early", "I have the total. Time to hand it in.", `Answer[${yenText(s.yen)}]`, "Not accepted. The question asks for US dollars.", {});
  } else {
    const slip = slipOf(s), right = s.usd === correctUsd(q);
    add("answer", "I have an amount in dollars. I can answer.", `Answer[${money(s.usd)}]`, right ? "Accepted." : complaint[slip ?? "service"], right ? {} : { slip }, right);
  }
  // A slip can be noticed before the waiter does: the evidence is already in the trace.
  if (slipOf(s) === "service") add("notice", "Wait. The menu said 10% service, and I left it out.", `Calculate[${q} × ${price.toLocaleString("en-US")} × 1.10]`, yenText(full), { yen: full, usd: null });
  if (slipOf(s) === "branch") add("notice", "Wait. This dinner was in Ginza, and I read another branch’s menu.", "Search[Sushi Kanda Ginza menu]", menuSeen(PRICE), { price: PRICE, yen: null, usd: null });
  if (slipOf(s) === "guess") add("notice", "Wait. I made that price up. I should look it up.", "Search[Sushi Kanda set dinner price]", branchesSeen, { branches: true, price: null, yen: null, usd: null });
  if (slipOf(s) === "rate") add("notice", "Wait. I never checked the exchange rate.", "Search[yen to dollar rate today]", `¥${RATE} to the dollar.`, { rate: RATE, usd: null });
  if (out.length < 3 && !slipOf(s)) add("check", "I should add it all up once more to be safe.", `Calculate[${q} × ${price.toLocaleString("en-US")} × 1.10]`, yenText(full), {});
  if (out.length < 3 && s.usd !== null && !slipOf(s)) add("menu", "I should read the menu again first.", "Search[Sushi Kanda Ginza menu]", menuSeen(PRICE), {});
  return out;
}

// Shuffles by step so the useful thought has no fixed place. No randomness, so the first render is stable.
export function shuffled(list: Move[], step: number, sets: number) {
  const turn = (step * 7 + sets * 3 + 1) % list.length, turned = [...list.slice(turn), ...list.slice(0, turn)];
  return step % 2 ? turned.reverse() : turned;
}

// The actions-only agent. We wrote its run to show the failure the paper describes: it repeats itself and drops a detail.
export function actOnly(sets: number): Entry[] {
  const bare = sets * PRICE;
  return [
    { action: "Search[Sushi Kanda set dinner price]", seen: branchesSeen },
    { action: "Search[Sushi Kanda set dinner price]", seen: branchesSeen },
    { action: "Search[Sushi Kanda Ginza menu]", seen: menuSeen(PRICE) },
    { action: `Calculate[${sets} × 4,300]`, seen: yenText(bare) },
    { action: "Search[yen to dollar rate today]", seen: `¥${RATE} to the dollar.` },
    { action: `Calculate[${bare.toLocaleString("en-US")} ÷ ${RATE}]`, seen: money(actOnlyUsd(sets)) },
    { action: `Answer[${money(actOnlyUsd(sets))}]`, seen: "Not accepted." },
  ];
}
export const agentStars = (steps: number, correct: boolean): 0 | 1 | 2 | 3 => !correct ? 0 : steps <= LEAST ? 3 : steps <= LEAST + 2 ? 2 : 1;

/** Why an answer was turned away: one of the slips, or yen handed in for dollars. */
export const refusal = (entry: Entry): Slip | "yen" | null => !entry.seen.startsWith("Not accepted") ? null
  : entry.action.startsWith("Answer[¥") ? "yen" : (Object.keys(complaint) as Slip[]).find((slip) => complaint[slip] === entry.seen) ?? null;
const mistake: Record<Slip | "yen", string> = {
  guess: "You guessed the price of a set instead of looking it up.",
  branch: "You used the menu of another branch.",
  service: "You left out the 10% service.",
  rate: "You guessed the exchange rate instead of looking it up.",
  yen: "You handed in yen when the task asked for dollars.",
};
/** One line about how this player did, taken from their own run. */
export function agentDetail(trace: readonly Entry[], solved: boolean): string {
  const last = [...trace].reverse().map(refusal).find(Boolean), spare = trace.length - LEAST;
  if (last) return solved ? `${mistake[last]} The waiter’s answer showed you, and you put it right.` : `${mistake[last]} That is why your last answer was turned away.`;
  if (!solved) return "You used up every step before handing in an answer.";
  if (spare === 1) return "You were never turned away, though 1 step was more than you needed.";
  return spare ? `You were never turned away, though ${spare} steps were more than you needed.` : "You looked up every number before you used it, and wasted no step.";
}
