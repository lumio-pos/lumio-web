import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableLinkCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  Outlet,
  StockCount,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatDate, formatOutletTime } from "../../lib/format.ts";
import { formatCost } from "./quantity.ts";
import type { StaffNames } from "./staff-names.ts";

/** Also stands for a count that nobody gave a name. */
export const countMessage = defineMessage({
  id: "stock.counts.count",
  defaultMessage: "Opname",
});
const messages = defineMessages({
  businessDate: {
    id: "stock.counts.businessDate",
    defaultMessage: "Hari bisnis",
  },
  person: { id: "stock.counts.person", defaultMessage: "Dihitung oleh" },
  difference: {
    id: "stock.counts.difference",
    defaultMessage: "Selisih nilai",
  },
});
const appliedMessage = defineMessage<{ count: number; time: string }>({
  id: "stock.counts.applied",
  defaultMessage: "{count, number} item · diterapkan {time}",
});

type CountsTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  counts: StockCount[] | undefined;
  /** Undefined while it loads. */
  outlet: Outlet | undefined;
  canViewCosts: boolean;
  /** Undefined for a role that may not see the staff. */
  names: StaffNames | undefined;
  isBusy: boolean;
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

/** The stock counts of an outlet, the newest first. */
export function CountsTable({
  "aria-labelledby": labelledBy,
  counts,
  outlet,
  canViewCosts,
  names,
  isBusy,
  children,
}: CountsTableProps) {
  const intl = useIntl();
  const columns = 2 + (names ? 1 : 0) + (canViewCosts ? 1 : 0);
  return (
    <Table aria-labelledby={labelledBy} minWidth={800} isBusy={isBusy}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...countMessage} />
          </TableHeaderCell>
          <TableHeaderCell width={180}>
            <FormattedMessage {...messages.businessDate} />
          </TableHeaderCell>
          {names && (
            <TableHeaderCell width={200}>
              <FormattedMessage {...messages.person} />
            </TableHeaderCell>
          )}
          {canViewCosts && (
            <TableHeaderCell align="right" width={180}>
              <FormattedMessage {...messages.difference} />
            </TableHeaderCell>
          )}
        </tr>
      </thead>
      <tbody>{renderBody()}</tbody>
    </Table>
  );

  function renderBody() {
    if (!counts || !outlet) return <TableSkeleton rows={6} columns={columns} />;
    if (counts.length === 0) {
      return <TableMessage columns={columns}>{children}</TableMessage>;
    }
    return counts.map((count) => (
      <TableRow key={count.id}>
        <TableLinkCell
          to="/stock/counts/$stockCountId"
          params={{ stockCountId: count.id }}
          search={{ outletId: outlet.id }}
          secondary={intl.formatMessage(appliedMessage, {
            count: count.lineCount,
            time: formatOutletTime(intl, count.countedAt, [outlet]),
          })}
        >
          {count.name ?? intl.formatMessage(countMessage)}
        </TableLinkCell>
        <TableCell>{formatDate(intl, count.businessDate)}</TableCell>
        {names && (
          <TableCell>
            {names.isLoading ? (
              <SkeletonBar width={90} />
            ) : (
              (names.byId?.get(count.countedBy) ?? "—")
            )}
          </TableCell>
        )}
        {canViewCosts && (
          <TableCell align="right">
            {count.totalDifferenceCostAmount === null
              ? "—"
              : formatCost(intl, count.totalDifferenceCostAmount, {
                  hasSign: true,
                })}
          </TableCell>
        )}
      </TableRow>
    ));
  }
}
