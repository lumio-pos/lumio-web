import { expect, test } from "vitest";
import { itemSales } from "../../testing/home.ts";
import { bintaro, kemang } from "../../testing/outlets.ts";
import { sumByProduct } from "./item-sales.ts";

const on = (businessDate: string) => ({ businessDate, itemId: "coffee" });

test("adds up a product over its outlets and dates", () => {
  const products = sumByProduct([
    itemSales(bintaro, "Es Kopi", 2, 40_000, {
      ...on("2026-12-18"),
      discountAmount: 1_000,
    }),
    itemSales(kemang, "Es Kopi", 3, 60_000, {
      ...on("2026-12-18"),
      discountAmount: 2_000,
    }),
    itemSales(kemang, "Es Kopi", 5, 100_000, on("2026-12-19")),
  ]);

  expect(products).toEqual([
    {
      itemId: "coffee",
      name: "Es Kopi",
      quantity: 10,
      itemsAmount: 200_000,
      discountAmount: 3_000,
    },
  ]);
});

test("a line that a sale pushed on to the next page counts once, as it is now", () => {
  const [coffee] = sumByProduct([
    itemSales(kemang, "Es Kopi", 5, 100_000, on("2026-12-20")),
    itemSales(kemang, "Es Kopi", 6, 120_000, on("2026-12-20")),
  ]);

  expect(coffee).toMatchObject({ quantity: 6, itemsAmount: 120_000 });
});

test("a renamed product has the last name that is not empty", () => {
  const [coffee] = sumByProduct([
    itemSales(kemang, "Es Kopi", 1, 20_000, on("2026-12-18")),
    itemSales(kemang, "Es Kopi Aren", 1, 20_000, on("2026-12-19")),
    itemSales(kemang, " ", 1, 20_000, on("2026-12-20")),
  ]);

  expect(coffee.name).toBe("Es Kopi Aren");
});

test("the highest sales come first, and equal ones by name", () => {
  const products = sumByProduct([
    itemSales(kemang, "Teh", 1, 10_000),
    itemSales(kemang, "Salah catat", -1, -5_000),
    itemSales(kemang, "Air", 1, 10_000),
    itemSales(kemang, "Kopi", 1, 30_000),
  ]);

  expect(products.map(({ name }) => name)).toEqual([
    "Kopi",
    "Air",
    "Teh",
    "Salah catat",
  ]);
});
