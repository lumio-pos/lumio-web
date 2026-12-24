import type {
  PlanPrice,
  Subscription,
} from "../lib/api/generated/model/index.valibot.ts";

export const planPrice: PlanPrice = {
  monthlyPerOutlet: 199_000,
  yearlyPerOutlet: 1_990_000,
  taxMode: "none",
  taxRatePercent: null,
};

/** A business that has paid for a month, unless the changes say otherwise. */
export function subscription(
  changes: Partial<Subscription> = {},
): Subscription {
  return {
    status: {
      state: "active",
      sellingAllowed: true,
      stateEndsAt: "2027-01-08T02:00:00.000Z",
      changedAt: "2026-12-08T02:00:00.000Z",
    },
    billingInterval: "monthly",
    billableOutlets: 3,
    trialEndsAt: "2026-12-01T02:00:00.000Z",
    currentPeriodStart: "2026-12-08T02:00:00.000Z",
    currentPeriodEnd: "2027-01-08T02:00:00.000Z",
    graceEndsAt: null,
    deletionScheduledAt: null,
    ...changes,
  };
}
