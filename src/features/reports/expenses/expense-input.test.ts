import { createIntl } from "react-intl";
import * as v from "valibot";
import { expect, test } from "vitest";
import { expenseSchema, wholeBusiness } from "./expense-input.ts";

const today: Record<string, string> = {
  jakarta: "2026-12-20",
  jayapura: "2026-12-21",
};
const schema = expenseSchema(
  createIntl({ locale: "id" }),
  (outletId) => today[outletId ?? "jayapura"],
);

test.each([
  ["jakarta", "2026-12-20", true],
  ["jakarta", "2026-12-21", false],
  ["jayapura", "2026-12-21", true],
  [wholeBusiness, "2026-12-21", true],
  [wholeBusiness, "2026-12-22", false],
])("%s on %s goes by the today of the place", (outletId, businessDate, is) => {
  const fields = { outletId, businessDate, kind: "rent", amount: 1, note: "" };

  expect(v.is(schema, fields)).toBe(is);
});
