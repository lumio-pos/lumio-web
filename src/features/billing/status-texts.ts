import { defineMessages, type IntlShape } from "react-intl";
import type {
  Invoice,
  Subscription,
  SubscriptionStatus,
} from "../../lib/api/generated/model/index.valibot.ts";
import { suspendedSince } from "../../lib/suspension.ts";
import {
  formatBillDate,
  formatLastDay,
  formatNextInvoiceDate,
} from "./billing-dates.ts";

type Dated = { date: string };
type Which = { invoice: "first" | "next" };
type Ended = { period: "trial" | "paid"; date: string };

const headlines = defineMessages<{
  trial: Dated;
  active: Dated;
  payBefore: Dated;
  grace: Dated;
  readOnly: Dated;
  suspended: Dated;
}>({
  trial: {
    id: "billing.status.trialUntil",
    defaultMessage: "Masa coba sampai {date}",
  },
  active: {
    id: "billing.status.periodUntil",
    defaultMessage: "Periode berjalan sampai {date}",
  },
  payBefore: {
    id: "billing.status.payBefore",
    defaultMessage: "Bayar sebelum {date}",
  },
  grace: {
    id: "billing.status.graceUntil",
    defaultMessage: "Masa tenggang sampai {date}",
  },
  readOnly: {
    id: "billing.status.blockedSince",
    defaultMessage: "Jualan diblokir sejak {date}",
  },
  suspended: {
    id: "billing.status.suspendedSince",
    defaultMessage: "Dihentikan oleh Lumio sejak {date}",
  },
});

const sentences = defineMessages({
  allFeatures: {
    id: "billing.status.allFeatures",
    defaultMessage: "Semua fitur terbuka.",
  },
  firstIsPaid: {
    id: "billing.status.firstIsPaid",
    defaultMessage:
      "Tagihan pertama sudah lunas, jadi kasir tetap bisa jualan setelah masa coba.",
  },
  payInTrial: {
    id: "billing.status.payInTrial",
    defaultMessage:
      "Bayar sebelum masa coba selesai supaya kasir tetap bisa jualan.",
  },
  noOutlet: {
    id: "billing.status.noOutlet",
    defaultMessage: "Tidak ada outlet yang aktif.",
  },
  inPreparation: {
    id: "billing.status.inPreparation",
    defaultMessage: "Tagihan sedang disiapkan.",
  },
  sellsInGrace: {
    id: "billing.status.sellsInGrace",
    defaultMessage: "Kasir masih bisa jualan sampai masa tenggang selesai.",
  },
  reportsStay: {
    id: "billing.status.reportsStay",
    defaultMessage: "Laporan dan ekspor tetap bisa dibuka.",
  },
  newPeriod: {
    id: "billing.status.newPeriod",
    defaultMessage: "Setelah dibayar, periode baru mulai dari tanggal bayar.",
  },
  contactLumio: {
    id: "billing.status.contactLumio",
    defaultMessage: "Hubungi Lumio untuk membuka jualan lagi.",
  },
  payingIsNotEnough: {
    id: "billing.status.payingIsNotEnough",
    defaultMessage: "Membayar tagihan saja tidak membuka jualan lagi.",
  },
});
const sentencesWithValues = defineMessages<{
  issued: Which;
  comes: Which & Dated;
  paysFor: { interval: Invoice["billingInterval"]; count: number };
  ended: Ended;
  endedUnpaid: Ended;
  dataStays: Dated;
}>({
  issued: {
    id: "billing.status.issued",
    defaultMessage:
      "{invoice, select, first {Tagihan pertama} other {Tagihan berikutnya}} sudah terbit.",
  },
  comes: {
    id: "billing.status.comes",
    defaultMessage:
      "{invoice, select, first {Tagihan pertama} other {Tagihan berikutnya}} terbit {date}.",
  },
  paysFor: {
    id: "billing.status.paysFor",
    defaultMessage:
      "Bayar {interval, select, yearly {tahunan} other {bulanan}} untuk {count, number} outlet aktif.",
  },
  ended: {
    id: "billing.status.ended",
    defaultMessage:
      "{period, select, trial {Masa coba} other {Periode sebelumnya}} berakhir {date}.",
  },
  endedUnpaid: {
    id: "billing.status.endedUnpaid",
    defaultMessage:
      "{period, select, trial {Masa coba} other {Periode sebelumnya}} berakhir {date} dan tagihannya belum dibayar.",
  },
  dataStays: {
    id: "billing.status.dataStays",
    defaultMessage: "Data usahamu disimpan sampai {date}.",
  },
});

const banner = defineMessages({
  payInGrace: {
    id: "billing.banner.payInGrace",
    defaultMessage:
      "Bayar tagihan supaya kasir tetap bisa jualan setelah tanggal itu.",
  },
  sellsUntilThen: {
    id: "billing.banner.sellsUntilThen",
    defaultMessage: "Kasir masih bisa jualan sampai tanggal itu.",
  },
  readOnlyTitle: {
    id: "billing.banner.readOnlyTitle",
    defaultMessage: "Jualan diblokir",
  },
  suspendedTitle: {
    id: "billing.banner.suspendedTitle",
    defaultMessage: "Jualan dihentikan oleh Lumio",
  },
  payToSell: {
    id: "billing.banner.payToSell",
    defaultMessage: "Kasir tidak bisa jualan sampai tagihan dibayar.",
  },
  reportsStay: {
    id: "billing.banner.reportsStay",
    defaultMessage: "Laporan tetap bisa dibuka.",
  },
});

/** Null when none is open. Undefined when nobody can tell. */
export type OpenInvoice = Invoice | null | undefined;

/**
 * Whether the state says that a payment is late. The days of grace start when
 * the invoice is due, so the clock of the browser does not matter. A suspension
 * can start at any time, so its state says nothing about a payment.
 */
export function isPastDue(status: SubscriptionStatus): boolean {
  return (
    suspendedSince(status) === null &&
    (status.state === "grace" || status.state === "read_only")
  );
}

/** Whether this open invoice is late. In a suspension only its own date tells. */
export function isInvoiceLate(
  status: SubscriptionStatus,
  { dueAt }: Invoice,
  now: number,
): boolean {
  const isSuspended = suspendedSince(status) !== null;
  return isSuspended ? Date.parse(dueAt) <= now : isPastDue(status);
}

/**
 * What stands in the card of the state. It says about an invoice only what is
 * certain: a business without an active outlet gets none, and the list of the
 * invoices can fail.
 */
export function describeStatus(
  intl: IntlShape,
  subscription: Subscription,
  openInvoice: OpenInvoice,
  now: number,
): { headline: string; body: string } {
  const { status, currentPeriodStart, currentPeriodEnd, billableOutlets } =
    subscription;
  const hasNothingToBill = openInvoice === null && billableOutlets === 0;
  const lastDay = { date: formatLastDay(intl, status.stateEndsAt) };

  const tellInvoice = (invoice: Which["invoice"]) => {
    if (openInvoice) {
      return intl.formatMessage(sentencesWithValues.issued, { invoice });
    }
    if (openInvoice === undefined || hasNothingToBill) return undefined;
    const date = formatNextInvoiceDate(intl, subscription, now);
    return date
      ? intl.formatMessage(sentencesWithValues.comes, { invoice, date })
      : intl.formatMessage(sentences.inPreparation);
  };

  const suspendedAt = suspendedSince(status);
  if (suspendedAt !== null) {
    return {
      headline: intl.formatMessage(headlines.suspended, {
        date: formatBillDate(intl, suspendedAt),
      }),
      body: describeSuspension(intl, openInvoice),
    };
  }

  switch (status.state) {
    case "trial":
      return {
        headline: intl.formatMessage(headlines.trial, lastDay),
        body: join(
          intl.formatMessage(sentences.allFeatures),
          ...(currentPeriodStart
            ? [intl.formatMessage(sentences.firstIsPaid)]
            : [
                tellInvoice("first"),
                hasNothingToBill
                  ? undefined
                  : intl.formatMessage(sentences.payInTrial),
              ]),
        ),
      };
    case "active":
      return {
        headline: intl.formatMessage(headlines.active, lastDay),
        body: join(
          billableOutlets === 0
            ? intl.formatMessage(sentences.noOutlet)
            : intl.formatMessage(sentencesWithValues.paysFor, {
                interval: subscription.billingInterval ?? "monthly",
                count: billableOutlets,
              }),
          tellInvoice("next"),
        ),
      };
    case "grace": {
      const { ended, endedUnpaid } = sentencesWithValues;
      return {
        headline: intl.formatMessage(
          openInvoice ? headlines.payBefore : headlines.grace,
          lastDay,
        ),
        body: join(
          intl.formatMessage(openInvoice ? endedUnpaid : ended, {
            period: currentPeriodEnd ? "paid" : "trial",
            date: formatLastDay(
              intl,
              currentPeriodEnd ?? subscription.trialEndsAt,
            ),
          }),
          intl.formatMessage(sentences.sellsInGrace),
        ),
      };
    }
    case "read_only":
      return {
        headline: intl.formatMessage(headlines.readOnly, {
          date: formatBillDate(intl, status.changedAt),
        }),
        body: join(
          intl.formatMessage(sentences.reportsStay),
          intl.formatMessage(sentencesWithValues.dataStays, {
            date: formatLastDay(intl, subscription.deletionScheduledAt),
          }),
          openInvoice ? intl.formatMessage(sentences.newPeriod) : undefined,
        ),
      };
  }
}

/** What stands above the cards while the business is late or suspended. */
export function describeBanner(
  intl: IntlShape,
  { status }: Subscription,
  openInvoice: OpenInvoice,
): { tone: "warning" | "error"; title: string; text: string } | undefined {
  if (suspendedSince(status) !== null) {
    return {
      tone: "error",
      title: intl.formatMessage(banner.suspendedTitle),
      text: describeSuspension(intl, openInvoice),
    };
  }
  const hasNothingToPay = openInvoice === null;
  if (status.state === "grace") {
    return {
      tone: "warning",
      title: intl.formatMessage(headlines.grace, {
        date: formatLastDay(intl, status.stateEndsAt),
      }),
      text: intl.formatMessage(
        hasNothingToPay ? banner.sellsUntilThen : banner.payInGrace,
      ),
    };
  }
  if (status.state === "read_only") {
    return {
      tone: "error",
      title: intl.formatMessage(banner.readOnlyTitle),
      text: join(
        hasNothingToPay ? undefined : intl.formatMessage(banner.payToSell),
        intl.formatMessage(banner.reportsStay),
      ),
    };
  }
  return undefined;
}

function describeSuspension(intl: IntlShape, openInvoice: OpenInvoice): string {
  return join(
    intl.formatMessage(sentences.contactLumio),
    openInvoice ? intl.formatMessage(sentences.payingIsNotEnough) : undefined,
    intl.formatMessage(sentences.reportsStay),
  );
}

function join(...parts: (string | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
