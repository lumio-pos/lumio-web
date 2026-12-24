// A quantity has 3 decimals and a cost 4. They are multiplied as whole numbers
// of their smallest part, because the numbers of JavaScript round them.
function toParts(decimal: string, decimals: number): bigint {
  const [whole, fraction = ""] = decimal.split(".");
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

/** In ten-millionths of a rupiah, so that a sum is rounded only once. */
export function lineCost(quantity: string, unitCost: string): bigint {
  return toParts(quantity, 3) * toParts(unitCost, 4);
}

export function toRupiah(cost: bigint): number {
  return Number((cost + 5_000_000n) / 10_000_000n);
}
