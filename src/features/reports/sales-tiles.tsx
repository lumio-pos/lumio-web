import { defineMessages, useIntl } from "react-intl";
import {
  MetricTile,
  MetricTiles,
} from "../../components/ui/metric-tile/metric-tile.tsx";
import { formatRupiah } from "../../lib/format.ts";
import { type GrossProfit, profitNames, roundProfit } from "./gross-profit.ts";
import {
  averageAmount,
  figureNames,
  netAmount,
  type SalesFigures,
} from "./sales-summary.ts";

const captions = defineMessages<{
  net: { gross: string; refund: string };
  count: { average: string };
  discount: { days: number };
  profit: { cost: string };
  incompleteProfit: { amount: string };
}>({
  net: {
    id: "reports.sales.tiles.net",
    defaultMessage: "Kotor {gross}, refund {refund}",
  },
  count: {
    id: "reports.sales.tiles.count",
    defaultMessage: "Rata-rata {average} per transaksi",
  },
  discount: {
    id: "reports.sales.tiles.discount",
    defaultMessage: "Dari {days, number} hari",
  },
  profit: {
    id: "reports.sales.tiles.profit",
    defaultMessage: "Tanpa PBJT, modal barang {cost}",
  },
  incompleteProfit: {
    id: "reports.sales.tiles.incompleteProfit",
    defaultMessage: "Belum lengkap: penjualan {amount} tanpa data modal",
  },
});
const fixedCaptions = defineMessages({
  // Refunds outweigh the sales, or the two are equal.
  incompleteProfit: {
    id: "reports.sales.tiles.incompleteProfit.noAmount",
    defaultMessage: "Belum lengkap: ada transaksi tanpa data modal",
  },
  tax: {
    id: "reports.sales.tiles.tax",
    defaultMessage: "Sudah termasuk di penjualan kotor",
  },
  passThrough: {
    id: "reports.sales.tiles.passThrough",
    defaultMessage: "Hanya lewat di toko, tidak termasuk penjualan",
  },
});

type SalesTilesProps = {
  /** Of the whole report. Undefined while it loads. */
  total: SalesFigures | undefined;
  /** Undefined for a role that does not see costs too. */
  profit: GrossProfit | undefined;
  /** Some day has sales or refunds without a known cost. */
  isProfitIncomplete: boolean;
  dayCount: number;
};

export function SalesTiles({
  total,
  profit,
  isProfitIncomplete,
  dayCount,
}: SalesTilesProps) {
  const intl = useIntl();
  const amount = (value: number) => formatRupiah(intl, value);
  const rounded = profit && roundProfit(profit);
  return (
    <MetricTiles isBusy={!total}>
      <MetricTile
        label={intl.formatMessage(figureNames.net)}
        figure={total && amount(netAmount(total))}
        caption={
          total &&
          intl.formatMessage(captions.net, {
            gross: amount(total.totalAmount),
            refund: amount(total.refundAmount),
          })
        }
      />
      <MetricTile
        label={intl.formatMessage(figureNames.count)}
        figure={total && intl.formatNumber(total.salesCount)}
        caption={
          total &&
          intl.formatMessage(captions.count, {
            average: amount(averageAmount(total)),
          })
        }
      />
      <MetricTile
        label={intl.formatMessage(figureNames.discount)}
        figure={total && amount(total.discountAmount)}
        caption={
          total && intl.formatMessage(captions.discount, { days: dayCount })
        }
      />
      <MetricTile
        label={intl.formatMessage(figureNames.tax)}
        figure={total && amount(total.taxAmount)}
        caption={total && intl.formatMessage(fixedCaptions.tax)}
      />
      {rounded && (
        <MetricTile
          label={intl.formatMessage(profitNames.profit)}
          figure={amount(rounded.profit)}
          caption={describeProfit(rounded)}
        />
      )}
      {total && total.passThroughAmount !== 0 && (
        <MetricTile
          label={intl.formatMessage(figureNames.passThrough)}
          figure={amount(total.passThroughAmount)}
          caption={intl.formatMessage(fixedCaptions.passThrough)}
        />
      )}
    </MetricTiles>
  );

  function describeProfit({ cost, uncosted }: GrossProfit): string {
    if (!isProfitIncomplete) {
      return intl.formatMessage(captions.profit, { cost: amount(cost) });
    }
    return uncosted > 0
      ? intl.formatMessage(captions.incompleteProfit, {
          amount: amount(uncosted),
        })
      : intl.formatMessage(fixedCaptions.incompleteProfit);
  }
}
