import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
} from "react-intl";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import type { Shift } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah, formatTime } from "../../../lib/format.ts";
import { otherDate } from "./moments.ts";

/** The names of the columns, wherever shifts are listed. */
export const shiftColumns = defineMessages({
  openedBy: { id: "reports.shifts.openedBy", defaultMessage: "Dibuka oleh" },
  hours: { id: "reports.shifts.hours", defaultMessage: "Jam" },
  difference: {
    id: "reports.shifts.difference",
    defaultMessage: "Selisih kas",
  },
  status: { id: "reports.shifts.status", defaultMessage: "Status" },
  toShift: { id: "reports.shifts.toShift", defaultMessage: "Buka" },
});
const statusMessages = defineMessages({
  open: { id: "reports.shifts.open", defaultMessage: "Buka" },
  closed: { id: "reports.shifts.closed", defaultMessage: "Ditutup" },
});
const sinceMessage = defineMessage<{ time: string }>({
  id: "reports.shifts.since",
  defaultMessage: "Sejak {time}",
});
const closedOnMessage = defineMessage<{ date: string }>({
  id: "reports.shifts.closedOn",
  defaultMessage: "Ditutup {date}",
});

export function ShiftBadge({ status }: Pick<Shift, "status">) {
  return (
    <Badge tone={status === "open" ? "warning" : "neutral"}>
      <FormattedMessage {...statusMessages[status]} />
    </Badge>
  );
}

/** A dash without a count, which is not the same as no difference. */
export function formatDifference(
  intl: IntlShape,
  cashDifference: number | null,
): string {
  return cashDifference === null
    ? "—"
    : formatRupiah(intl, cashDifference, { hasSign: true });
}

/** Joined by hand: a range of Intl adds both dates past midnight. */
export function formatHours(
  intl: IntlShape,
  { openedAt, closedAt }: Shift,
  zone: { timeZone: string; hasZoneLabel?: boolean },
): string {
  if (closedAt === null) {
    const time = formatTime(intl, openedAt, zone);
    return intl.formatMessage(sinceMessage, { time });
  }
  const from = formatTime(intl, openedAt, { timeZone: zone.timeZone });
  return `${from}–${formatTime(intl, closedAt, zone)}`;
}

/** Undefined for a shift that was closed on its business date, or not yet. */
export function sayOtherCloseDate(
  intl: IntlShape,
  { closedAt, businessDate }: Shift,
  timeZone: string,
): string | undefined {
  if (closedAt === null) return undefined;
  const date = otherDate(intl, closedAt, timeZone, businessDate);
  return date && intl.formatMessage(closedOnMessage, { date });
}
