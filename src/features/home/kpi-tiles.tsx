import {
  defineMessage,
  defineMessages,
  type IntlShape,
  useIntl,
} from "react-intl";
import {
  MetricTile,
  MetricTiles,
} from "../../components/ui/metric-tile/metric-tile.tsx";
import { todayRange } from "../../lib/business-date.ts";
import { formatRupiah, formatWeekday } from "../../lib/format.ts";
import { hasFailed } from "../../lib/query-state.ts";
import {
  hasSales,
  type SalesProps,
  type SalesSum,
  sumSales,
} from "./sales-summary.ts";

const messages = defineMessages({
  netSales: {
    id: "home.tiles.netSales",
    defaultMessage: "Penjualan bersih hari ini",
  },
  salesCount: { id: "home.tiles.salesCount", defaultMessage: "Transaksi" },
  average: {
    id: "home.tiles.average",
    defaultMessage: "Rata-rata per transaksi",
  },
  refund: { id: "home.tiles.refund", defaultMessage: "Refund" },
  noSales: { id: "home.tiles.noSales", defaultMessage: "Belum ada penjualan" },
});
const weekAgoMessage = defineMessage<{ weekday: string; figure: string }>({
  id: "home.tiles.weekAgo",
  defaultMessage: "{weekday} lalu {figure}",
});

const tiles = ["netSales", "salesCount", "average", "refund"] as const;

/**
 * The sales of today in four figures, each with the one of a week ago. Without
 * an outlet they are zero.
 */
export function KpiTiles({ sales, outlets }: SalesProps) {
  const intl = useIntl();
  // The chart says so, with the only button for another try.
  if (hasFailed(sales)) return null;
  if (!sales.data || !outlets) {
    return (
      <MetricTiles isBusy>
        {tiles.map((tile) => (
          <MetricTile key={tile} label={intl.formatMessage(messages[tile])} />
        ))}
      </MetricTiles>
    );
  }

  const { rows } = sales.data;
  const today = figuresOf(intl, sumSales(rows, outlets, { daysAgo: 0 }));
  const weekAgo = figuresOf(intl, sumSales(rows, outlets, { daysAgo: 7 }));
  const weekday = hasSales(rows, outlets)
    ? formatWeekday(intl, todayRange(outlets).from)
    : undefined;
  return (
    <MetricTiles>
      {tiles.map((tile) => (
        <MetricTile
          key={tile}
          label={intl.formatMessage(messages[tile])}
          figure={today[tile]}
          caption={
            weekday
              ? intl.formatMessage(weekAgoMessage, {
                  weekday,
                  figure: weekAgo[tile],
                })
              : intl.formatMessage(messages.noSales)
          }
        />
      ))}
    </MetricTiles>
  );
}

function figuresOf(
  intl: IntlShape,
  sum: SalesSum,
): Record<(typeof tiles)[number], string> {
  return {
    netSales: formatRupiah(intl, sum.netAmount),
    salesCount: intl.formatNumber(sum.salesCount),
    average: formatRupiah(intl, sum.averageAmount),
    refund: formatRupiah(intl, sum.refundAmount),
  };
}
