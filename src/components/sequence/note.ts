// A fixed-size note that holds words by adding patterns on top of each other, and a reader that takes them out again.
// The arithmetic is real; the patterns are random and nothing here is trained. The seed (114) was picked because its
// losses are close to the average over hundreds of seeds, for packing everything and for packing only the surprises.
export type Fact = {
  word: string;
  /** What else the reader considers for this place in the sentence. */
  others: string[];
  /** What the reader writes when this word was left out: `word`, once it has read `after` ('' means always). */
  habit?: { after: string; word: string };
};
export type Sentence = { parts: (string | Fact)[]; words: number };
export type Back = { fact: Fact; word?: string; from: 'note' | 'habit' | 'nothing'; right: boolean };

/** One point for a word that arrives, and one off for a word that comes out wrong. A gap costs nothing. */
export function scoreBack(back: Back[]) {
  const arrived = back.filter(item => item.right).length, wrong = back.filter(item => item.word && !item.right).length;
  return { arrived, wrong, points: Math.max(0, arrived - wrong) };
}
/** Packing every word gets 11 of 27, and random packs average about 10. Leaving out what the reader can guess gets 17 to 21. */
export const noteStars = (points: number): 0 | 1 | 2 | 3 => points >= 20 ? 3 : points >= 17 ? 2 : points >= 14 ? 1 : 0;

export const noteSize = 32;

const f = (word: string, others: string, after?: string, habit = word): Fact => ({ word, others: others.split(','), ...(after !== undefined ? { habit: { after, word: habit } } : {}) });
export const sentences: Sentence[] = [
  { words: 6, parts: ['The', f('red', 'grey,white,black,brown,small,old', 'fox'), f('fox', 'dog,cat,bird,horse,child,wolf'), f('runs', 'sleeps,barks,eats,hides,jumps,waits', 'fox'), 'at', f('night', 'noon,dawn,home,school,sea,work')] },
  { words: 12, parts: ['The', f('grey', 'red,white,black,brown,small,old', 'cat', 'black'), f('cat', 'dog,fox,bird,horse,child,fish', 'swims', 'fish'), f('swims', 'runs,sleeps,eats,hides,jumps,waits', 'cat', 'sleeps'), 'across the', f('lake', 'road,field,river,yard,room,town', 'swims'), 'with', f('two', 'three,four,five,six,seven,ten'), f('ducks', 'dogs,birds,boys,girls,friends,frogs', 'lake'), 'on', f('Sunday', 'Monday,Tuesday,Friday,Saturday,Thursday,Wednesday')] },
  { words: 28, parts: ['On', f('Monday', 'Sunday,Tuesday,Friday,Saturday,Thursday,Wednesday'), f('morning', 'evening,afternoon,night,noon,midnight,dawn', ''), 'the', f('small', 'big,old,young,fast,loud,wet', 'dog', 'big'), f('brown', 'red,white,black,grey,golden,spotted', 'dog'), f('dog', 'cat,fox,bird,horse,child,wolf', 'barked'), 'from the', f('bakery', 'farm,bank,hotel,library,station,market'), f('barked', 'ran,slept,ate,jumped,waited,smiled', 'dog'), f('twice', 'loudly,once,softly,often,again,daily', 'barked', 'loudly'), 'at the', f('tall', 'short,old,young,new,tired,kind'), f('mail carrier', 'teacher,baker,doctor,driver,farmer,painter', 'barked'), 'who', f('dropped', 'brought,read,lost,found,sold,opened', 'mail carrier', 'brought'), f('nine', 'two,three,four,five,six,ten'), f('letters', 'books,keys,coins,apples,cups,hats', 'mail carrier'), 'in the', f('cold', 'warm,deep,wide,muddy,clear,blue', 'river'), f('river', 'road,field,lake,yard,box,pond'), 'behind the', f('school', 'church,shop,station,bank,farm,hotel')] },
];
export const factsOf = (sentence: Sentence) => sentence.parts.filter((part): part is Fact => typeof part !== 'string');
export const sentenceText = (sentence: Sentence) => `${sentence.parts.map(part => typeof part === 'string' ? part : part.word).join(' ')}.`;

/** A repeatable random pattern of +1 and −1 for one word in one place. */
export function pattern(place: number, word: string): number[] {
  let state = 2166136261 ^ 114;
  for (const char of `${place}:${word}`) state = Math.imul(state ^ char.codePointAt(0)!, 16777619);
  return Array.from({ length: noteSize }, () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return (t ^ (t >>> 14)) & 1 ? 1 : -1;
  });
}
/** The note: the packed words' patterns added together. It has the same number of numbers however much goes in. */
export function writeNote(sentence: Sentence, packed: number[]): number[] {
  const note = Array.from({ length: noteSize }, () => 0);
  for (const place of packed) pattern(place, factsOf(sentence)[place]!.word).forEach((value, i) => { note[i]! += value; });
  return note;
}
export const match = (note: number[], place: number, word: string) => pattern(place, word).reduce((sum, value, i) => sum + value * note[i]!, 0) / noteSize;
/** Read back each packed place as the closest-matching word. Places left out fall back on habit, or stay empty. */
export function readNote(sentence: Sentence, packed: number[]): Back[] {
  const note = writeNote(sentence, packed);
  const out: Back[] = factsOf(sentence).map((fact, place) => {
    if (!packed.includes(place)) return { fact, from: 'nothing', right: false };
    const [word] = [fact.word, ...fact.others].map(option => [option, match(note, place, option)] as const).reduce((best, item) => item[1] > best[1] ? item : best);
    return { fact, word, from: 'note', right: word === fact.word };
  });
  for (let changed = true; changed;) {
    changed = false;
    for (const back of out) {
      const habit = back.fact.habit;
      if (back.word || !habit || (habit.after && !out.some(item => item.word === habit.after))) continue;
      back.word = habit.word; back.from = 'habit'; back.right = habit.word === back.fact.word; changed = true;
    }
  }
  return out;
}
/** What cost a no-star player the most: words left out, words blurred by a crowded note, or room spent on words the reader could guess. */
export function packFault(packs: number[][]): 'few' | 'many' | 'wrong' {
  let blurred = 0, missing = 0, wasted = 0, packed = 0, surprises = 0;
  packs.forEach((places, i) => {
    const sentence = sentences[i]!;
    packed += places.length;
    readNote(sentence, places).forEach(({ fact, from, right }, place) => {
      if (fact.habit?.word !== fact.word) surprises++;
      if (from === 'note') {
        if (!right) blurred++;
        if (readNote(sentence, places.filter(other => other !== place))[place]!.right) wasted++;
      } else if (!right) missing++;
    });
  });
  return blurred >= missing ? 'many' : wasted && packed * 2 >= surprises ? 'wrong' : 'few';
}
export const factTotal = sentences.reduce((sum, sentence) => sum + factsOf(sentence).length, 0);
