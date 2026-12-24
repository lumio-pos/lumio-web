import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import { extras, option, optionGroup, sizes } from "../../testing/products.ts";
import { describeOptions, describeRule } from "./option-groups.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });
const withPlainBlanks = (text: string) => text.replace(/\s/g, " ");

test.each([
  [0, 1, "Opsional, maks. 1"],
  [0, 3, "Opsional, maks. 3"],
  [1, 1, "Wajib, pilih 1"],
  [2, 2, "Wajib, pilih 2"],
  [1, 3, "Wajib, pilih 1 sampai 3"],
])("%d to %d options is the rule: %s", (minChoices, maxChoices, text) => {
  expect(describeRule(intl, { ...sizes, minChoices, maxChoices })).toBe(text);
});

test("the options stand in their order with what each adds to the price", () => {
  const describe = (group: typeof sizes) =>
    withPlainBlanks(describeOptions(intl, group));

  expect(describe(sizes)).toBe("Regular, Large +Rp 5.000");
  expect(describe(extras)).toBe(
    "Extra shot +Rp 6.000, Oat milk +Rp 8.000, Sirup karamel +Rp 5.000",
  );
  expect(
    describe(
      optionGroup("10", "Gelas", [
        option("60", "Bawa sendiri", -2_000),
        option("61", "Gelas kertas", 0, { isActive: false }),
        option("62", "Gelas plastik"),
      ]),
    ),
  ).toBe("Bawa sendiri -Rp 2.000, Gelas plastik");
});
