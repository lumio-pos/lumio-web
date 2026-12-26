import {
  MoneyIcon,
  WarningCircleIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import {
  MetricTile,
  MetricTiles,
} from "../../components/ui/metric-tile/metric-tile.tsx";
import type { List } from "../../lib/api/all-pages.ts";
import type {
  StockAlert,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { hasFailed } from "../../lib/query-state.ts";
import { stockValue } from "./quantity.ts";
import { allLevelsQuery, stockAlertsQuery } from "./stock-queries.ts";

const messages = defineMessages({
  low: { id: "stock.tiles.low", defaultMessage: "Menipis" },
  lowCaption: {
    id: "stock.tiles.lowCaption",
    defaultMessage: "Di bawah batas menipis",
  },
  negative: { id: "stock.tiles.negative", defaultMessage: "Minus" },
  negativeCaption: {
    id: "stock.tiles.negativeCaption",
    defaultMessage: "Terjual melebihi stok tercatat",
  },
  value: { id: "stock.tiles.value", defaultMessage: "Nilai stok" },
  valueCaption: {
    id: "stock.tiles.valueCaption",
    defaultMessage: "Dari biaya per satuan",
  },
});
const itemsMessage = defineMessage<{ count: number }>({
  id: "stock.tiles.items",
  defaultMessage: "{count, number} item",
});

type StockTilesProps = {
  /** Undefined while the outlets load. */
  outletId: string | undefined;
  canViewCosts: boolean;
};

/** The figures of one outlet. They follow no filter of the list below. */
export function StockTiles({ outletId, canViewCosts }: StockTilesProps) {
  const intl = useIntl();
  const isKnown = outletId !== undefined;
  const alerts = useQuery({
    ...stockAlertsQuery(outletId ?? ""),
    enabled: isKnown,
  });
  // The API has no field for it, so all levels are added up here.
  const total = useQuery({
    ...allLevelsQuery(outletId ?? ""),
    enabled: isKnown && canViewCosts,
    select: toValue,
  });
  // The list stands below, and says by itself what runs low.
  if (hasFailed(alerts)) return null;

  const count = (matches: (alert: StockAlert) => boolean) => {
    if (!alerts.data) return undefined;
    // There are more items than are read.
    if (!alerts.data.isComplete) return "–";
    return intl.formatMessage(itemsMessage, {
      count: alerts.data.rows.filter(matches).length,
    });
  };
  const value = describeValue();
  return (
    <MetricTiles isBusy={!alerts.data || (canViewCosts && !value)}>
      <MetricTile
        icon={WarningIcon}
        tone="warning"
        label={intl.formatMessage(messages.low)}
        figure={count(({ isLow, isNegative }) => isLow && !isNegative)}
        caption={intl.formatMessage(messages.lowCaption)}
      />
      <MetricTile
        icon={WarningCircleIcon}
        tone="error"
        label={intl.formatMessage(messages.negative)}
        figure={count(({ isNegative }) => isNegative)}
        caption={intl.formatMessage(messages.negativeCaption)}
      />
      {canViewCosts && (
        <MetricTile
          icon={MoneyIcon}
          label={intl.formatMessage(messages.value)}
          figure={value}
          caption={intl.formatMessage(messages.valueCaption)}
        />
      )}
    </MetricTiles>
  );

  function describeValue(): string | undefined {
    if (total.data !== undefined) return formatRupiah(intl, total.data);
    return hasFailed(total) ? "–" : undefined;
  }
}

/**
 * A level below zero holds no goods, and the quantity of an item that is not
 * tracked any more is out of date.
 */
const toValue = ({ rows }: List<StockLevel>) =>
  stockValue(
    rows.filter(({ isStocked, isNegative }) => isStocked && !isNegative),
  );
