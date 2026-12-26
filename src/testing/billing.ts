import type {
  Invoice,
  PlanPrice,
  Subscription,
  SubscriptionStatus,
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
      suspendedAt: null,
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

// Days start at midnight in Jakarta, which is still the day before in UTC.
const firstOfNovember = "2026-10-31T17:00:00.000Z";
const firstOfDecember = "2026-11-30T17:00:00.000Z";
const firstOfJanuary = "2026-12-31T17:00:00.000Z";
const eighthOfJanuary = "2027-01-07T17:00:00.000Z";

/** The last period that the business of the design has paid. */
const december = {
  billableOutlets: 4,
  currentPeriodStart: firstOfDecember,
  currentPeriodEnd: firstOfJanuary,
};

const suspendedStatus: SubscriptionStatus = {
  state: "read_only",
  sellingAllowed: false,
  stateEndsAt: null,
  changedAt: "2026-12-18T03:00:00.000Z",
  suspendedAt: "2026-12-18T03:00:00.000Z",
};

/** The business in each state, as the design draws it. */
export const subscriptions = {
  trial: subscription({
    status: {
      state: "trial",
      sellingAllowed: true,
      stateEndsAt: "2027-01-19T09:00:00.000Z",
      changedAt: "2026-12-20T09:00:00.000Z",
      suspendedAt: null,
    },
    billingInterval: null,
    trialEndsAt: "2027-01-19T09:00:00.000Z",
    currentPeriodStart: null,
    currentPeriodEnd: null,
  }),
  active: subscription({
    ...december,
    status: {
      state: "active",
      sellingAllowed: true,
      stateEndsAt: firstOfJanuary,
      changedAt: firstOfDecember,
      suspendedAt: null,
    },
  }),
  grace: subscription({
    ...december,
    status: {
      state: "grace",
      sellingAllowed: true,
      stateEndsAt: eighthOfJanuary,
      changedAt: firstOfJanuary,
      suspendedAt: null,
    },
    graceEndsAt: eighthOfJanuary,
  }),
  readOnly: subscription({
    ...december,
    status: {
      state: "read_only",
      sellingAllowed: false,
      stateEndsAt: null,
      changedAt: eighthOfJanuary,
      suspendedAt: null,
    },
    deletionScheduledAt: "2028-01-07T17:00:00.000Z",
  }),
  /** By Lumio, in the middle of a period that is paid. */
  suspended: subscription({ ...december, status: suspendedStatus }),
};

/** An invoice that is paid, unless the changes say otherwise. */
export function invoice(changes: Partial<Invoice> = {}): Invoice {
  return {
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9d02",
    number: "LUM-2026-00118",
    status: "paid",
    billingInterval: "monthly",
    periodStart: firstOfDecember,
    periodEnd: firstOfJanuary,
    issuedAt: "2026-11-17T02:00:00.000Z",
    dueAt: firstOfDecember,
    paidAt: "2026-11-27T17:00:00.000Z",
    paymentReference: "BCA 2811 0442",
    transfer: null,
    lines: [
      {
        kind: "outlet_period",
        description: "4 outlets, monthly",
        quantity: 4,
        unitAmount: 199_000,
        amount: 796_000,
        coveredFrom: null,
        coveredTo: null,
      },
    ],
    subtotal: 796_000,
    taxMode: "none",
    taxRatePercent: null,
    taxBase: null,
    taxAmount: 0,
    total: 796_000,
    buyerName: "Kopi Senja",
    buyerTaxId: null,
    ...changes,
  };
}

/** With one outlet in Makassar that is new since 20 December. */
export const openInvoice = invoice({
  id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9d03",
  number: "LUM-2026-00142",
  status: "open",
  periodStart: firstOfJanuary,
  periodEnd: "2027-01-31T17:00:00.000Z",
  issuedAt: "2026-12-17T02:00:00.000Z",
  dueAt: firstOfJanuary,
  paidAt: null,
  paymentReference: null,
  transfer: {
    bankName: "BCA",
    accountNumber: "0123 456 789",
    accountHolder: "PT Lumio Kasir Indonesia",
    reference: "LUM-2026-00142",
  },
  lines: [
    ...invoice().lines,
    {
      kind: "outlet_pro_rata",
      description: "Kopi Senja · Makassar, 12 days",
      quantity: 1,
      unitAmount: 77_032,
      amount: 77_032,
      coveredFrom: "2026-12-19T16:00:00.000Z",
      coveredTo: "2026-12-31T16:00:00.000Z",
    },
  ],
  subtotal: 873_032,
  total: 873_032,
});

/** The history that the design draws, newest first. */
export const invoices = [
  openInvoice,
  invoice(),
  invoice({
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9d01",
    number: "LUM-2026-00087",
    periodStart: firstOfNovember,
    periodEnd: firstOfDecember,
    issuedAt: "2026-10-17T02:00:00.000Z",
    dueAt: firstOfNovember,
    paidAt: "2026-10-29T17:00:00.000Z",
    lines: [
      {
        ...invoice().lines[0],
        description: "3 outlets, monthly",
        quantity: 3,
        amount: 597_000,
      },
    ],
    subtotal: 597_000,
    total: 597_000,
  }),
];
