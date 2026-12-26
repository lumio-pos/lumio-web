import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import { session } from "../testing/session.ts";
import { readOnlyReason } from "./access.ts";
import type { Session } from "./api/generated/model/index.valibot.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

function subscription(
  changes: Partial<Session["subscriptionStatus"]>,
): Pick<Session, "subscriptionStatus"> {
  return {
    subscriptionStatus: { ...session().subscriptionStatus, ...changes },
  };
}

test.each<[string, Session["permissions"], string]>([
  [
    "the invoices",
    ["outlets.view", "billing.view"],
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  ],
  ["no invoices", ["outlets.view"], "Minta pemilik membayar langganan."],
])(
  "a role that sees %s learns why data cannot be changed",
  (_what, permissions, reason) => {
    const stopped = subscription({ state: "read_only", sellingAllowed: false });

    expect(readOnlyReason(intl, session({ ...stopped, permissions }))).toBe(
      reason,
    );
  },
);

test("goes by what the subscription allows and not by the name of its state", () => {
  const allowed = subscription({ state: "read_only", sellingAllowed: true });
  const refused = subscription({ state: "grace", sellingAllowed: false });

  expect(readOnlyReason(intl, session(allowed))).toBeUndefined();
  expect(readOnlyReason(intl, session(refused))).toBeDefined();
});
