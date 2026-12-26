import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import { subscriptions } from "../testing/billing.ts";
import { session } from "../testing/session.ts";
import { readOnlyReason } from "./access.ts";
import type { Session } from "./api/generated/model/index.valibot.ts";
import type { StatusWithSuspension } from "./suspension.ts";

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

test.each<[string, Session["permissions"], string]>([
  [
    "the invoices",
    ["outlets.view", "billing.view"],
    "Usahamu dihentikan oleh Lumio. Hubungi Lumio untuk mengubah data.",
  ],
  ["no invoices", ["outlets.view"], "Minta pemilik menghubungi Lumio."],
])(
  "a role that sees %s learns that Lumio suspended the business",
  (_what, permissions, reason) => {
    const subscriptionStatus = subscriptions.suspended.status;

    expect(
      readOnlyReason(intl, session({ subscriptionStatus, permissions })),
    ).toBe(reason);
  },
);

test("an answer that says that nobody suspended the business asks for the payment", () => {
  const subscriptionStatus: StatusWithSuspension = {
    ...subscriptions.readOnly.status,
    suspendedAt: null,
  };

  expect(
    readOnlyReason(
      intl,
      session({ subscriptionStatus, permissions: ["billing.view"] }),
    ),
  ).toBe("Langganan berhenti. Bayar tagihan untuk mengubah data.");
});

test("goes by what the subscription allows and not by the name of its state", () => {
  const allowed = subscription({ state: "read_only", sellingAllowed: true });
  const refused = subscription({ state: "grace", sellingAllowed: false });

  expect(readOnlyReason(intl, session(allowed))).toBeUndefined();
  expect(readOnlyReason(intl, session(refused))).toBeDefined();
});
