/**
 * As drawn, or wider when an amount needs it. A cell would cut one that is too
 * long.
 */
export function columnWidth(
  drawnWidth: number,
  amounts: string[],
  padding = 16,
): number {
  // Linux draws a digit of a total 10 wide, other systems a little less.
  const widths = amounts.map(({ length }) => padding + 10 * length);
  return Math.max(drawnWidth, ...widths);
}
