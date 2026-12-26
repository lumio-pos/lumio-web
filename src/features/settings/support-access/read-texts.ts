import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import * as v from "valibot";
import type { SupportAccessEvent } from "../../../lib/api/generated/model/index.valibot.ts";

const templates = defineMessages<{
  sales: { outlet: string; dates: string };
  sale: { number: string };
  failedList: { outlet: string };
  failed: { code: string; device: string };
  failedAt: { code: string; device: string; outlet: string };
}>({
  sales: {
    id: "settings.support.read.sales",
    defaultMessage: "Daftar penjualan {outlet}, {dates}",
  },
  sale: {
    id: "settings.support.read.sale",
    defaultMessage: "Penjualan {number}",
  },
  failedList: {
    id: "settings.support.read.failedList",
    defaultMessage: "Daftar data yang gagal terkirim, {outlet}",
  },
  failed: {
    id: "settings.support.read.failed",
    defaultMessage: "Data gagal {code} dari {device}",
  },
  failedAt: {
    id: "settings.support.read.failedAt",
    defaultMessage: "Data gagal {code} dari {device}, {outlet}",
  },
});
const everyOutletMessage = defineMessage({
  id: "settings.support.read.everyOutlet",
  defaultMessage: "semua outlet",
});

// The contract leaves the details open. What does not fit is shown as an action
// that the page does not know.
const businessDate = v.pipe(v.string(), v.isoDate());
const SalesDetails = v.object({
  outletName: v.nullable(v.string()),
  businessDateFrom: businessDate,
  businessDateTo: businessDate,
});
const SaleDetails = v.object({ receiptNumber: v.string() });
const FailedListDetails = v.object({ outletName: v.nullable(v.string()) });
const FailedDetails = v.object({
  errorCode: v.string(),
  deviceName: v.string(),
  outletName: v.nullable(v.string()),
});

// The page tells them above the list.
const answers = new Set([
  "support_access.request",
  "support_access.allow",
  "support_access.refuse",
  "support_access.end",
]);

// Each page of these lists that support opens is an entry of its own.
const lists = new Map<string, v.GenericSchema>([
  ["support_access.list_sales", SalesDetails],
  ["support_access.list_failed_operations", FailedListDetails],
]);

export function isRead({ action }: SupportAccessEvent): boolean {
  return !answers.has(action);
}

/** Entries that differ only in their time, the newest first. */
export type Fold = [SupportAccessEvent, ...SupportAccessEvent[]];

/** Puts together the reads of one list that follow each other. */
export function foldReads(reads: SupportAccessEvent[]): Fold[] {
  const folds: Fold[] = [];
  for (const read of reads) {
    const last = folds.at(-1);
    if (last && isSameList(last[0], read)) last.push(read);
    else folds.push([read]);
  }
  return folds;
}

function isSameList(newest: SupportAccessEvent, read: SupportAccessEvent) {
  const schema = lists.get(read.action);
  return (
    schema !== undefined &&
    v.is(schema, read.details) &&
    newest.action === read.action &&
    newest.requestId === read.requestId &&
    JSON.stringify(newest.details) === JSON.stringify(read.details)
  );
}

/** What support opened. An action that the web app does not know, as it is. */
export function describeRead(
  intl: IntlShape,
  event: SupportAccessEvent,
): string {
  return describeKnown(intl, event) ?? event.action;
}

function describeKnown(
  intl: IntlShape,
  { action, at, details }: SupportAccessEvent,
): string | undefined {
  const nameOutlet = (name: string | null) =>
    name ?? intl.formatMessage(everyOutletMessage);
  switch (action) {
    case "support_access.list_sales": {
      const { success, output } = v.safeParse(SalesDetails, details);
      if (!success) return undefined;
      return intl.formatMessage(templates.sales, {
        outlet: nameOutlet(output.outletName),
        dates: formatDays(intl, output, at),
      });
    }
    case "support_access.open_sale": {
      const { success, output } = v.safeParse(SaleDetails, details);
      if (!success) return undefined;
      return intl.formatMessage(templates.sale, {
        number: output.receiptNumber,
      });
    }
    case "support_access.list_failed_operations": {
      const { success, output } = v.safeParse(FailedListDetails, details);
      if (!success) return undefined;
      return intl.formatMessage(templates.failedList, {
        outlet: nameOutlet(output.outletName),
      });
    }
    case "support_access.open_failed_operation": {
      const { success, output } = v.safeParse(FailedDetails, details);
      if (!success) return undefined;
      const { errorCode: code, deviceName: device, outletName } = output;
      return outletName === null
        ? intl.formatMessage(templates.failed, { code, device })
        : intl.formatMessage(templates.failedAt, {
            code,
            device,
            outlet: outletName,
          });
    }
    default:
      return undefined;
  }
}

/** "20–24 Des", with the year when it is not the one of the read. */
function formatDays(
  intl: IntlShape,
  {
    businessDateFrom: from,
    businessDateTo: to,
  }: v.InferOutput<typeof SalesDetails>,
  readAt: string,
): string {
  const isSameYear = [from, to].every(
    (date) => date.slice(0, 4) === readAt.slice(0, 4),
  );
  return intl.formatDateTimeRange(from, to, {
    // A business date is a text, read as midnight UTC.
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: isSameYear ? undefined : "numeric",
  });
}
