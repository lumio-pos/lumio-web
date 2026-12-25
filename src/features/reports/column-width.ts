// What a total, the heaviest text of a table, takes in Chromium and Firefox: a
// digit is 9.6 wide, a minus 9.1, a dot 5.6, the blank after "Rp" 2.8, a plus
// 10.3, "R" 10.5 and "p" 10.7. Rounded up, because Linux draws each character
// at whole pixels. On other systems that leaves spare room.
const digitWidth = 10;
// A minus counts as a digit.
const otherWidths: Record<string, number | undefined> = {
  ".": 6,
  "\u00a0": 3,
  "+": 11,
  R: 11,
  p: 11,
};

/**
 * As drawn, or wider when an amount needs it. A cell would cut one that is too
 * long.
 */
export function columnWidth(
  drawnWidth: number,
  amounts: string[],
  padding = 16,
): number {
  const widths = amounts.map((amount) =>
    [...amount].reduce(
      (sum, character) => sum + (otherWidths[character] ?? digitWidth),
      padding,
    ),
  );
  return Math.max(drawnWidth, ...widths);
}
