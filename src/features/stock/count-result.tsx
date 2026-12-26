import { MoneyIcon, PackageIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import {
  MetricTile,
  MetricTiles,
} from "../../components/ui/metric-tile/metric-tile.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type {
  Session,
  StockCount,
  StockCountLine,
} from "../../lib/api/generated/model/index.valibot.ts";
import { isLoading } from "../../lib/query-state.ts";
import { describeItem } from "./describe-item.ts";
import { formatCost, formatDifference, formatQuantity } from "./quantity.ts";
import {
  allLevelsQuery,
  ingredientsQuery,
  toLevelsByItem,
} from "./stock-queries.ts";

const messages = defineMessages({
  counted: {
    id: "stock.countResult.counted",
    defaultMessage: "Item dihitung",
  },
  countedCaption: {
    id: "stock.countResult.countedCaption",
    defaultMessage: "Item lain tidak diubah",
  },
  total: { id: "stock.countResult.total", defaultMessage: "Selisih nilai" },
  totalCaption: {
    id: "stock.countResult.totalCaption",
    defaultMessage: "Dari biaya per satuan saat opname",
  },
  item: { id: "stock.countResult.item", defaultMessage: "Item" },
  recorded: { id: "stock.countResult.recorded", defaultMessage: "Tercatat" },
  quantity: { id: "stock.countResult.quantity", defaultMessage: "Dihitung" },
  difference: {
    id: "stock.countResult.difference",
    defaultMessage: "Selisih",
  },
  cost: { id: "stock.countResult.cost", defaultMessage: "Nilai selisih" },
});
const itemsMessage = defineMessage<{ count: number }>({
  id: "stock.countResult.items",
  defaultMessage: "{count, number} item",
});
const pendingDevicesMessage = defineMessage<{ count: number }>({
  id: "stock.countResult.pendingDevices",
  defaultMessage:
    "{count, number} tablet belum sinkron saat opname. Penjualannya mengurangi stok setelah ini, jadi angkanya bisa sedikit beda.",
});

type CountResultProps = {
  session: Session;
  /** Undefined while the outlets load. */
  outletId: string | undefined;
  /** Undefined while it loads. */
  count: StockCount | undefined;
  /** The heading that names the table. */
  titleId: string;
};

/** What a stock count has found for each item, the losses first. */
export function CountResult({
  session,
  outletId,
  count,
  titleId,
}: CountResultProps) {
  const intl = useIntl();
  const canViewCosts = session.permissions.includes("costs.view");
  // For the units, which a line does not have.
  const levels = useQuery({
    ...allLevelsQuery(outletId ?? ""),
    enabled: outletId !== undefined,
    select: toLevelsByItem,
  });
  const ingredients = useQuery({
    ...ingredientsQuery,
    enabled: session.permissions.includes("catalogue.view"),
  });
  const lines = isLoading(levels) ? undefined : count?.lines;

  return (
    <>
      {count && count.pendingDeviceCount > 0 && (
        <StatusBanner isStatic tone="warning">
          {intl.formatMessage(pendingDevicesMessage, {
            count: count.pendingDeviceCount,
          })}
        </StatusBanner>
      )}
      <MetricTiles isBusy={!count}>
        <MetricTile
          icon={PackageIcon}
          label={intl.formatMessage(messages.counted)}
          figure={
            count &&
            intl.formatMessage(itemsMessage, { count: count.lines.length })
          }
          caption={intl.formatMessage(messages.countedCaption)}
        />
        {canViewCosts && (
          <MetricTile
            icon={MoneyIcon}
            label={intl.formatMessage(messages.total)}
            figure={count && describeCost(count.totalDifferenceCostAmount)}
            caption={intl.formatMessage(messages.totalCaption)}
          />
        )}
      </MetricTiles>
      <Table aria-labelledby={titleId} minWidth={840} isBusy={!lines}>
        <thead>
          <tr>
            <TableHeaderCell>
              <FormattedMessage {...messages.item} />
            </TableHeaderCell>
            <TableHeaderCell align="right" width={150}>
              <FormattedMessage {...messages.recorded} />
            </TableHeaderCell>
            <TableHeaderCell align="right" width={150}>
              <FormattedMessage {...messages.quantity} />
            </TableHeaderCell>
            <TableHeaderCell align="right" width={150}>
              <FormattedMessage {...messages.difference} />
            </TableHeaderCell>
            {canViewCosts && (
              <TableHeaderCell align="right" width={170}>
                <FormattedMessage {...messages.cost} />
              </TableHeaderCell>
            )}
          </tr>
        </thead>
        <tbody>
          {!lines && <TableSkeleton rows={6} columns={canViewCosts ? 5 : 4} />}
          {lines && [...lines].sort(byLoss).map(renderLine)}
        </tbody>
      </Table>
    </>
  );

  function renderLine({
    itemId,
    itemName,
    expectedQuantity,
    countedQuantity,
    difference,
    differenceCostAmount,
  }: StockCountLine) {
    const unit = levels.data?.get(itemId)?.unit;
    return (
      <TableRow key={itemId}>
        <TableCell
          isRowHeader
          secondary={describeItem(intl, { itemId, unit }, ingredients.data)}
        >
          {itemName}
        </TableCell>
        <TableCell align="right">
          {formatQuantity(intl, expectedQuantity, unit)}
        </TableCell>
        <TableCell align="right">
          {formatQuantity(intl, countedQuantity, unit)}
        </TableCell>
        <TableCell align="right">
          {formatDifference(intl, difference, unit)}
        </TableCell>
        {canViewCosts && (
          <TableCell align="right">
            {describeCost(differenceCostAmount)}
          </TableCell>
        )}
      </TableRow>
    );
  }

  function describeCost(cost: string | null): string {
    return cost === null ? "—" : formatCost(intl, cost, { hasSign: true });
  }
}

/**
 * What is missing, then what is too much, then what was right. The larger
 * amount stands first, and the names keep the order of the API.
 */
function byLoss(a: StockCountLine, b: StockCountLine): number {
  const rank = ({ difference }: StockCountLine) => {
    if (Number(difference) === 0) return 2;
    return difference.startsWith("-") ? 0 : 1;
  };
  const size = ({ differenceCostAmount }: StockCountLine) =>
    Math.abs(Number(differenceCostAmount));
  return rank(a) - rank(b) || size(b) - size(a);
}
