import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import { outlets } from "../../testing/products.ts";
import { bintaro, denpasar, kemang, sudirman } from "../../testing/outlets.ts";
import { describeAvailability } from "./availability.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

test.each([
  ["Semua outlet", []],
  ["2 dari 3 outlet", [sudirman.id]],
  ["Kopi Senja · Kemang saja", [bintaro.id, sudirman.id]],
  ["Tidak dijual", [bintaro.id, kemang.id, sudirman.id]],
  // Archived, or one that the person does not work in.
  ["Semua outlet", [denpasar.id]],
  ["2 dari 3 outlet", [denpasar.id, kemang.id]],
])("reads %s without %o", (text, unavailableOutletIds) => {
  expect(describeAvailability(intl, { unavailableOutletIds }, outlets)).toBe(
    text,
  );
});

test("does not name the only outlet of a business", () => {
  const sold = { unavailableOutletIds: [] };
  const notSold = { unavailableOutletIds: [kemang.id] };

  expect(describeAvailability(intl, sold, [kemang])).toBe("Semua outlet");
  expect(describeAvailability(intl, notSold, [kemang])).toBe("Tidak dijual");
});
