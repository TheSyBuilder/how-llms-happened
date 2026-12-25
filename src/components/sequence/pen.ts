// Joined letters drawn for this site, one pen path each, plus the window that follows the pen along the text.
// This is a drawing, not output from Graves's network. Baseline is y = 0; letters rise to negative y.
type Glyph = { width: number; path: string; second?: string };
const bowl = 'M0 -6C8 -14 16 -34 32 -36C26 -42 8 -38 7 -18C6 2 24 4 32';
const stem = 'M0 -6C14 -20 26 -60 22 -84C19 -98 8 -90 10 -70L12 0';
const glyphs: Record<string, Glyph> = {
  h: { width: 52, path: `${stem}C14 -22 24 -42 33 -38C42 -34 36 -14 37 -6C38 2 46 2 52 -6` },
  a: { width: 50, path: `${bowl} -34C30 -16 28 0 36 0C42 0 46 -3 50 -6` },
  n: { width: 52, path: 'M0 -6C6 -16 8 -36 12 -36C17 -36 14 -14 13 0C16 -22 26 -40 34 -37C42 -34 36 -14 37 -6C38 2 46 2 52 -6' },
  d: { width: 51, path: `${bowl} -30C36 -52 38 -76 38 -88C37 -60 32 -24 35 -6C37 2 45 1 51 -6` },
  i: { width: 29, path: 'M0 -6C6 -14 10 -26 12 -37C11 -24 9 -8 13 -2C17 2 24 -1 29 -6', second: 'M15 -52L16 -51' },
  k: { width: 52, path: `${stem}C14 -18 26 -42 35 -36C42 -30 28 -20 16 -19C26 -18 28 -2 38 0C44 1 48 -3 52 -6` },
  ' ': { width: 26, path: '' },
};
export const penText = 'hand and ink';
// Small tilts, so a repeated letter is not an exact copy.
const tilt = [0, 2, -2, 1, 0, -1, 3, -2, 0, 2, -1, 1];
let left = 0;
export const letters = Array.from(penText, (char, i) => {
  const glyph = glyphs[char]!, at = left;
  left += glyph.width;
  return { char, x: at, tilt: tilt[i]!, ...glyph };
});
export const inkWidth = left;
/** Which letter the pen is on, and how far through it, for progress from 0 to 1 across the line. */
export function penAt(progress: number) {
  const x = Math.min(1, Math.max(0, progress)) * inkWidth, i = Math.max(0, letters.findLastIndex(letter => letter.x <= x));
  const index = progress >= 1 ? letters.length - 1 : i, letter = letters[index]!;
  return { index, part: Math.min(1, (x - letter.x) / letter.width), x };
}
/** The window: one bump centred on the pen's place in the text. Between two letters it covers both. */
export function windowAt(progress: number): number[] {
  const { index, part } = penAt(progress), centre = index + part;
  return letters.map((_, i) => Math.exp(-(((i + .5 - centre) / .42) ** 2) / 2));
}
