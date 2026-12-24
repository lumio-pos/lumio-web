/** The list after the entry at `index` went one place up or down. */
export function moved(ids: string[], index: number, step: -1 | 1): string[] {
  const next = [...ids];
  [next[index], next[index + step]] = [ids[index + step], ids[index]];
  return next;
}
