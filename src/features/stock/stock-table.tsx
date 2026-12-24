import { PackageIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import {
  type MenuAction,
  RowMenu,
} from "../../components/ui/menu/row-menu.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableMessage,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type { StockLevel } from "../../lib/api/generated/model/index.valibot.ts";
import { formatQuantity, formatUnitCost } from "./quantity.ts";
import type { Ingredients } from "./stock-queries.ts";

const messages = defineMessages({
  item: { id: "stock.table.item", defaultMessage: "Item" },
  onHand: { id: "stock.table.onHand", defaultMessage: "Di tangan" },
  threshold: { id: "stock.table.threshold", defaultMessage: "Batas menipis" },
  averageCost: {
    id: "stock.table.averageCost",
    defaultMessage: "Biaya rata-rata",
  },
  status: { id: "stock.table.status", defaultMessage: "Status" },
  actions: { id: "stock.table.actions", defaultMessage: "Aksi" },
  safe: { id: "stock.table.safe", defaultMessage: "Aman" },
  low: { id: "stock.table.low", defaultMessage: "Menipis" },
  negative: { id: "stock.table.negative", defaultMessage: "Minus" },
  ingredient: { id: "stock.table.ingredient", defaultMessage: "Bahan baku" },
  product: { id: "stock.table.product", defaultMessage: "Produk" },
  untracked: { id: "stock.table.untracked", defaultMessage: "tidak dilacak" },
});

type StockTableProps = {
  "aria-labelledby": string;
  /** Undefined while they load. */
  levels: StockLevel[] | undefined;
  /** Undefined while they load, and for a role that may not see them. */
  ingredients: Ingredients | undefined;
  canViewCosts: boolean;
  isBusy: boolean;
  /** What the person can do with an item. Undefined without the right. */
  toActions?: (level: StockLevel) => MenuAction[];
  /** Takes the place of the rows when there is none. */
  children: ReactNode;
};

export function StockTable({
  "aria-labelledby": labelledBy,
  levels,
  ingredients,
  canViewCosts,
  isBusy,
  toActions,
  children,
}: StockTableProps) {
  const columns = 4 + (canViewCosts ? 1 : 0) + (toActions ? 1 : 0);
  return (
    <Table aria-labelledby={labelledBy} minWidth={900} isBusy={isBusy}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.item} />
          </TableHeaderCell>
          <TableHeaderCell align="right" width={140}>
            <FormattedMessage {...messages.onHand} />
          </TableHeaderCell>
          <TableHeaderCell align="right" width={140}>
            <FormattedMessage {...messages.threshold} />
          </TableHeaderCell>
          {canViewCosts && (
            <TableHeaderCell align="right" width={160}>
              <FormattedMessage {...messages.averageCost} />
            </TableHeaderCell>
          )}
          <TableHeaderCell width={130}>
            <FormattedMessage {...messages.status} />
          </TableHeaderCell>
          {toActions && (
            <TableHeaderCell width={72} isLabelHidden>
              <FormattedMessage {...messages.actions} />
            </TableHeaderCell>
          )}
        </tr>
      </thead>
      <tbody>
        {!levels && <TableSkeleton rows={6} columns={columns} />}
        {levels?.length === 0 && (
          <TableMessage columns={columns}>{children}</TableMessage>
        )}
        {levels?.map((level) => (
          <LevelRow
            key={level.itemId}
            level={level}
            ingredients={ingredients}
            canViewCosts={canViewCosts}
          >
            {toActions && (
              <TableActionCell>
                <RowMenu name={level.itemName} actions={toActions(level)} />
              </TableActionCell>
            )}
          </LevelRow>
        ))}
      </tbody>
    </Table>
  );
}

type LevelRowProps = {
  level: StockLevel;
  ingredients: Ingredients | undefined;
  canViewCosts: boolean;
  /** The last cell, when there is a column of actions. */
  children: ReactNode;
};

function LevelRow({
  level,
  ingredients,
  canViewCosts,
  children,
}: LevelRowProps) {
  const intl = useIntl();
  const { itemName, unit, onHand, lowStockThreshold, averageCostAmount } =
    level;
  return (
    <TableRow>
      <TableCell
        isRowHeader
        icon={PackageIcon}
        secondary={describeItem(intl, level, ingredients)}
      >
        {itemName}
      </TableCell>
      <TableCell align="right">{formatQuantity(intl, onHand, unit)}</TableCell>
      <TableCell align="right">
        {lowStockThreshold === null
          ? "—"
          : formatQuantity(intl, lowStockThreshold, unit)}
      </TableCell>
      {canViewCosts && (
        <TableCell align="right">
          {/* 0 means that nothing was bought yet, not that it is free. */}
          {averageCostAmount === null || Number(averageCostAmount) === 0
            ? "—"
            : formatUnitCost(intl, averageCostAmount, unit)}
        </TableCell>
      )}
      <TableCell>
        <LevelStatus level={level} />
      </TableCell>
      {children}
    </TableRow>
  );
}

/** "Bahan baku · ml", or the unit alone while nobody can tell the kind. */
function describeItem(
  intl: IntlShape,
  { itemId, unit }: StockLevel,
  ingredients: Ingredients | undefined,
): string {
  const ingredient = ingredients?.byId.get(itemId);
  if (ingredient) {
    const kind = [intl.formatMessage(messages.ingredient), unit];
    // Every write on it is refused.
    if (!ingredient.isStocked)
      kind.push(intl.formatMessage(messages.untracked));
    return kind.join(" · ");
  }
  return ingredients?.isComplete
    ? `${intl.formatMessage(messages.product)} · ${unit}`
    : unit;
}

function LevelStatus({ level }: { level: StockLevel }) {
  if (level.isNegative) {
    return (
      <Badge tone="error">
        <FormattedMessage {...messages.negative} />
      </Badge>
    );
  }
  if (level.isLow) {
    return (
      <Badge tone="warning">
        <FormattedMessage {...messages.low} />
      </Badge>
    );
  }
  return (
    <Badge tone="neutral">
      <FormattedMessage {...messages.safe} />
    </Badge>
  );
}
