// A business can have fifty outlets, and a list can name fifty products.
const mostAtOnce = 6;
let running = 0;
const waiting: (() => void)[] = [];

/** Sends a request of a page that has many of them, a few at a time. */
export async function inTurn<Answer>(
  ask: () => Promise<Answer>,
): Promise<Answer> {
  if (running < mostAtOnce) running += 1;
  // Gets the place of one that is done, so nobody can come in between.
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await ask();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}
