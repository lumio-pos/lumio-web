import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import { kemang } from "../../testing/outlets.ts";
import {
  beans,
  bottledTea,
  caramel,
  cup,
  ice,
  items,
  level,
  levels,
  milk,
  palmSugar,
  pastry,
  water,
} from "../../testing/stock.ts";
import { type CountLine, countSchema, sumUp, toCountLines } from "./count.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

const namesOf = (...input: Parameters<typeof toCountLines>) =>
  toCountLines(...input).map(({ itemName }) => itemName);

test("the ingredients come first, and each kind by name", () => {
  expect(namesOf(levels, items, [])).toEqual(
    [beans, cup, palmSugar, milk, water, pastry, bottledTea].map(
      ({ name }) => name,
    ),
  );
});

test("what never came in can be counted, and what nobody tracks cannot", () => {
  const archived = { isActive: false };
  const all = [
    beans,
    { ...caramel, costAmount: "35" },
    ice,
    { ...cup, ...archived },
    { ...water, ...archived },
  ];
  // The ice was tracked before. The water still has a stock, the cup never had.
  const known = [level(beans, "10"), level(ice, "5"), level(water, "2")];

  expect(toCountLines(known, all, [])).toMatchObject([
    { itemId: beans.id, onHand: "10" },
    { itemId: caramel.id, onHand: "0", unitCostAmount: "35" },
    { itemId: water.id, onHand: "2" },
  ]);
  // A number that somebody has typed does not go away with its line.
  expect(namesOf(known, all, [ice.id, cup.id])).toEqual([
    beans.name,
    cup.name,
    ice.name,
    caramel.name,
    water.name,
  ]);
});

test("the sum leaves out what is empty and what cannot be read yet", () => {
  const lines = toCountLines(levels, items, []);
  const counted = { [beans.id]: "4.100", [cup.id]: "1.5", [water.id]: " " };

  expect(sumUp(lines, counted)).toEqual({ filled: 2, cost: -39_000 });
});

const shelf = (count: number): CountLine[] =>
  Array.from({ length: count }, (_, index) => ({
    ...level(beans, "1"),
    itemId: `item-${index}`,
  }));

function check(lines: CountLine[], counted: Record<string, string>) {
  const { output, issues } = v.safeParse(countSchema(intl, lines), {
    outletId: kemang.id,
    name: "",
    counted,
  });
  return issues
    ? issues.map((issue) => [v.getDotPath(issue), issue.message])
    : output;
}

test("only the lines with a number are sent, and 0 is a number", () => {
  expect(
    check(shelf(4), { "item-1": "0", "item-2": "  ", "item-3": "1.500,5" }),
  ).toEqual({
    outletId: kemang.id,
    name: null,
    counted: [
      { itemId: "item-1", countedQuantity: "0" },
      { itemId: "item-3", countedQuantity: "1500.5" },
    ],
  });
});

test("a count without a number is told so at its first line", () => {
  expect(check(shelf(3), {})).toEqual([
    ["counted.item-0", "Isi jumlah minimal satu item."],
  ]);
});

test("a count takes 500 lines, and the next one says what to do", () => {
  const full = Object.fromEntries(
    shelf(501).map(({ itemId }) => [itemId, "1"]),
  );
  expect(check(shelf(502), { ...full, "item-500": "" })).toMatchObject({
    name: null,
  });

  expect(check(shelf(502), { ...full, "item-3": "", "item-501": "1" })).toEqual(
    [
      [
        "counted.item-501",
        "Satu opname maksimal 500 item. Terapkan ini dulu, lalu hitung sisanya di opname baru.",
      ],
    ],
  );
});
