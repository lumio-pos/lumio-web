import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  StockLevel,
  StockMovement,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatShortDateTime, formatTime } from "../../lib/format.ts";
import { movementMessages } from "./movement-types.ts";
import { formatCost, formatQuantity } from "./quantity.ts";
import { reasonMessages } from "./reasons.ts";
import type { StaffNames } from "./staff-names.ts";

const messages = defineMessages({
  time: { id: "stock.history.time", defaultMessage: "Waktu" },
  item: { id: "stock.history.item", defaultMessage: "Item" },
  kind: { id: "stock.history.kind", defaultMessage: "Jenis" },
  change: { id: "stock.history.change", defaultMessage: "Perubahan" },
  value: { id: "stock.history.value", defaultMessage: "Nilai" },
  person: { id: "stock.history.person", defaultMessage: "Oleh" },
  belowZero: {
    id: "stock.history.belowZero",
    defaultMessage: "Stok jadi minus",
  },
  returned: {
    id: "stock.history.returned",
    defaultMessage: "Kembali ke stok",
  },
});
const thrownAwayMessage = defineMessage<{ quantity: string }>({
  id: "stock.history.thrownAway",
  defaultMessage: "Refund, {quantity} dibuang",
});

type HistoryTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  movements: StockMovement[] | undefined;
  /** By their items, for the units, which a change does not have. */
  levels: Map<string, StockLevel> | undefined;
  /** Of the outlet. Undefined while it loads. */
  timeZone: string | undefined;
  canViewCosts: boolean;
  /** Undefined for a role that may not see the staff. */
  names: StaffNames | undefined;
  isBusy: boolean;
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

/** Every change of the stock, the newest first. */
export function HistoryTable({
  "aria-labelledby": labelledBy,
  movements,
  levels,
  timeZone,
  canViewCosts,
  names,
  isBusy,
  children,
}: HistoryTableProps) {
  const intl = useIntl();
  const columns = 4 + (canViewCosts ? 1 : 0) + (names ? 1 : 0);
  const zone = timeZone === undefined ? undefined : zoneOf(intl, timeZone);
  return (
    <Table aria-labelledby={labelledBy} minWidth={960} isBusy={isBusy}>
      <thead>
        <tr>
          {/* Another year has to fit too. */}
          <TableHeaderCell width={zone?.hasZoneLabel ? 180 : 144}>
            <FormattedMessage {...messages.time} />
          </TableHeaderCell>
          <TableHeaderCell>
            <FormattedMessage {...messages.item} />
          </TableHeaderCell>
          <TableHeaderCell width={220}>
            <FormattedMessage {...messages.kind} />
          </TableHeaderCell>
          <TableHeaderCell align="right" width={130}>
            <FormattedMessage {...messages.change} />
          </TableHeaderCell>
          {canViewCosts && (
            <TableHeaderCell align="right" width={130}>
              <FormattedMessage {...messages.value} />
            </TableHeaderCell>
          )}
          {names && (
            <TableHeaderCell width={150}>
              <FormattedMessage {...messages.person} />
            </TableHeaderCell>
          )}
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
    </Table>
  );

  function renderBody() {
    if (!movements || !zone) {
      return <TableSkeleton rows={6} columns={columns} />;
    }
    if (movements.length === 0) {
      return <TableMessage columns={columns}>{children}</TableMessage>;
    }
    return movements.map((movement) => {
      const { id, itemId, itemName, type, occurredAt, staffId } = movement;
      const { quantityDelta, totalCostAmount } = movement;
      const unit = levels?.get(itemId)?.unit;
      return (
        <TableRow key={id}>
          <TableCell>{formatShortDateTime(intl, occurredAt, zone)}</TableCell>
          <TableCell isRowHeader>{itemName}</TableCell>
          <TableCell secondary={describeCause(intl, movement, unit)}>
            {intl.formatMessage(movementMessages[type])}
          </TableCell>
          <TableCell align="right">
            {formatQuantity(intl, quantityDelta, unit, { hasSign: true })}
          </TableCell>
          {canViewCosts && (
            <TableCell align="right">
              {totalCostAmount === null
                ? "—"
                : formatCost(intl, totalCostAmount)}
            </TableCell>
          )}
          {names && (
            <TableCell>
              {names.isLoading ? (
                <SkeletonBar width={90} />
              ) : (
                (names.byId?.get(staffId ?? "") ?? "—")
              )}
            </TableCell>
          )}
        </TableRow>
      );
    });
  }
}

/** The clock of an outlet. Its times name their zone when it is another here. */
function zoneOf(intl: IntlShape, timeZone: string) {
  const now = new Date().toISOString();
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timeIn = (zone: string) => formatTime(intl, now, { timeZone: zone });
  return { timeZone, hasZoneLabel: timeIn(timeZone) !== timeIn(here) };
}

/** Why it happened, and what the person wrote about it. */
function describeCause(
  intl: IntlShape,
  {
    type,
    reason,
    reference,
    note,
    isNegativeAfter,
    wastedQuantity,
  }: StockMovement,
  unit: string | undefined,
): string | undefined {
  if (type === "refund_return") return intl.formatMessage(messages.returned);
  if (type === "sale") {
    return isNegativeAfter ? intl.formatMessage(messages.belowZero) : undefined;
  }
  // The sale had taken it from the stock already, so nothing changes.
  if (reason === "refund") {
    return intl.formatMessage(thrownAwayMessage, {
      quantity: formatQuantity(intl, wastedQuantity ?? "0", unit),
    });
  }
  // "Lainnya" says less than the note, which it always has.
  const cause =
    reason && reason !== "other" && intl.formatMessage(reasonMessages[reason]);
  return [cause, reference, note].filter(Boolean).join(" · ");
}
