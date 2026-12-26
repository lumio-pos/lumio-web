import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import {
  Table,
  TableArrowCell,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableRow,
  TableSkeleton,
} from "../../../components/ui/table/table.tsx";
import type { DayCloseSummary } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah, formatWeekdayDate } from "../../../lib/format.ts";
import { columnWidth } from "../column-width.ts";
import styles from "./cells.module.css";
import type { OutletDays } from "./days-query.ts";

const messages = defineMessages({
  date: { id: "reports.days.date", defaultMessage: "Hari bisnis" },
  status: { id: "reports.days.status", defaultMessage: "Status" },
  cash: { id: "reports.days.cash", defaultMessage: "Tunai" },
  nonCash: { id: "reports.days.nonCash", defaultMessage: "Non-tunai" },
  net: { id: "reports.days.net", defaultMessage: "Total bersih" },
  difference: {
    id: "reports.days.difference",
    defaultMessage: "Selisih kas",
  },
  open: { id: "reports.days.open", defaultMessage: "Buka" },
  complete: { id: "reports.days.complete", defaultMessage: "Lengkap" },
  incomplete: {
    id: "reports.days.incomplete",
    defaultMessage: "Belum lengkap",
  },
  today: {
    id: "reports.days.today",
    defaultMessage: "Hari ini, masih berjalan",
  },
});
const reasonMessages = defineMessages<{
  todayWithShifts: { count: number };
  openShifts: { count: number };
  pendingDevices: { count: number };
}>({
  todayWithShifts: {
    id: "reports.days.todayWithShifts",
    defaultMessage: "Hari ini · {count, number} shift masih buka",
  },
  openShifts: {
    id: "reports.days.openShifts",
    defaultMessage: "{count, number} shift buka",
  },
  pendingDevices: {
    id: "reports.days.pendingDevices",
    defaultMessage: "{count, number} tablet belum sinkron",
  },
});
const pendingNamesMessage = defineMessage<{ names: string }>({
  id: "reports.days.pendingNames",
  defaultMessage: "{names} belum sinkron",
});

// With these widths the table fits a window of 1280.
const dateWidth = 144;
const statusWidth = 170;
const arrowWidth = 72;
const columns = [
  { id: "cash", width: 140 },
  { id: "nonCash", width: 140 },
  { id: "net", width: 150 },
  { id: "difference", width: 130 },
] as const;

type DaysTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  outletDays: OutletDays | undefined;
};

export function DaysTable({
  "aria-labelledby": labelledBy,
  outletDays,
}: DaysTableProps) {
  const intl = useIntl();
  const rows = outletDays?.days.map((day) => ({
    day,
    texts: toTexts(intl, day),
  }));
  const amountColumns = columns.map(({ id, width }) => ({
    id,
    width: columnWidth(width, rows?.map(({ texts }) => texts[id]) ?? []),
  }));
  const minWidth = amountColumns.reduce(
    (sum, { width }) => sum + width,
    dateWidth + statusWidth + arrowWidth,
  );
  return (
    <Table
      aria-labelledby={labelledBy}
      minWidth={minWidth}
      isBusy={!outletDays}
    >
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.date} />
          </TableHeaderCell>
          <TableHeaderCell width={statusWidth}>
            <FormattedMessage {...messages.status} />
          </TableHeaderCell>
          {amountColumns.map(({ id, width }) => (
            <TableHeaderCell key={id} align="right" width={width}>
              <FormattedMessage {...messages[id]} />
            </TableHeaderCell>
          ))}
          <TableHeaderCell width={arrowWidth} isLabelHidden>
            <FormattedMessage {...messages.open} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
    </Table>
  );

  function renderBody() {
    if (!outletDays || !rows) {
      return <TableSkeleton rows={6} columns={columns.length + 3} />;
    }
    const { outletId, today } = outletDays;
    return rows.map(({ day, texts }) => {
      const { businessDate, isComplete } = day;
      const reason = sayWhyItCanChange(intl, day, today);
      return (
        <TableRow key={businessDate}>
          <TableLinkCell
            to="/reports/day-close/$outletId/$businessDate"
            params={{ outletId, businessDate }}
            secondary={
              reason && <span className={styles.wrapped}>{reason}</span>
            }
          >
            {formatWeekdayDate(intl, businessDate)}
          </TableLinkCell>
          <TableCell>
            <Badge tone={isComplete ? "success" : "warning"}>
              <FormattedMessage
                {...(isComplete ? messages.complete : messages.incomplete)}
              />
            </Badge>
          </TableCell>
          {columns.map(({ id }) => (
            <TableCell key={id} align="right">
              {texts[id]}
            </TableCell>
          ))}
          <TableArrowCell />
        </TableRow>
      );
    });
  }
}

function toTexts(
  intl: IntlShape,
  { tenderTotals, cashDifference }: DayCloseSummary,
): Record<(typeof columns)[number]["id"], string> {
  let cash = 0;
  let nonCash = 0;
  for (const { kind, netAmount } of tenderTotals) {
    if (kind === "cash") cash += netAmount;
    else nonCash += netAmount;
  }
  return {
    cash: formatRupiah(intl, cash),
    nonCash: formatRupiah(intl, nonCash),
    net: formatRupiah(intl, cash + nonCash),
    difference:
      cashDifference === null
        ? "—"
        : formatRupiah(intl, cashDifference, { hasSign: true }),
  };
}

/** Empty for a day that is over and has all its data. */
function sayWhyItCanChange(
  intl: IntlShape,
  {
    businessDate,
    openShiftCount,
    pendingDeviceCount,
    pendingDeviceNames,
  }: DayCloseSummary,
  today: string,
): string {
  if (businessDate === today) {
    // Without the tablets: each of them is behind until the day is over.
    return openShiftCount > 0
      ? intl.formatMessage(reasonMessages.todayWithShifts, {
          count: openShiftCount,
        })
      : intl.formatMessage(messages.today);
  }
  const reasons: string[] = [];
  if (openShiftCount > 0) {
    reasons.push(
      intl.formatMessage(reasonMessages.openShifts, { count: openShiftCount }),
    );
  }
  if (pendingDeviceCount > 0) {
    reasons.push(sayWhichTablets(intl, pendingDeviceCount, pendingDeviceNames));
  }
  return reasons.join(" · ");
}

/** Only the number when there are more than two, or when a name is missing. */
function sayWhichTablets(
  intl: IntlShape,
  count: number,
  names: readonly string[],
): string {
  const hasEveryName =
    names.length === count && names.every((name) => name.trim() !== "");
  return count <= 2 && hasEveryName
    ? intl.formatMessage(pendingNamesMessage, { names: intl.formatList(names) })
    : intl.formatMessage(reasonMessages.pendingDevices, { count });
}
