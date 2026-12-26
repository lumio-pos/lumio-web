import { defineMessage, defineMessages, useIntl } from "react-intl";
import {
  MetricTile,
  MetricTiles,
} from "../../../components/ui/metric-tile/metric-tile.tsx";
import { formatRupiah } from "../../../lib/format.ts";
import type { ProfitFigures } from "./profit.ts";
import { figureNames } from "./profit-table.tsx";

const messages = defineMessages({
  salesCaption: {
    id: "reports.profit.tiles.sales",
    defaultMessage: "Setelah diskon dan refund",
  },
  costs: { id: "reports.profit.tiles.costs", defaultMessage: "Biaya" },
  netCaption: {
    id: "reports.profit.tiles.net",
    defaultMessage: "Laba kotor dikurangi biaya",
  },
  // Refunds outweigh the sales, or the two are equal.
  incomplete: {
    id: "reports.profit.tiles.incomplete.noAmount",
    defaultMessage: "Belum lengkap: ada transaksi tanpa data modal",
  },
});
const captions = defineMessages<{
  gross: { cost: string };
  costs: { drawer: string; entered: string };
}>({
  gross: {
    id: "reports.profit.tiles.gross",
    defaultMessage: "Modal barang {cost}",
  },
  costs: {
    id: "reports.profit.tiles.costsCaption",
    defaultMessage: "Dari laci {drawer}, biaya toko {entered}",
  },
});
const incompleteCaption = defineMessage<{ amount: string }>({
  id: "reports.profit.tiles.incomplete",
  defaultMessage: "Belum lengkap: penjualan {amount} tanpa data modal",
});

type ProfitTilesProps = {
  /** Of the whole report. Undefined while it loads. */
  total: ProfitFigures | undefined;
  /** Some day has sales or refunds without a known cost. */
  isIncomplete: boolean;
};

export function ProfitTiles({ total, isIncomplete }: ProfitTilesProps) {
  const intl = useIntl();
  const amount = (value: number) => formatRupiah(intl, value);
  return (
    <MetricTiles isBusy={!total}>
      <MetricTile
        label={intl.formatMessage(figureNames.sales)}
        figure={total && amount(total.sales)}
        caption={total && intl.formatMessage(messages.salesCaption)}
      />
      <MetricTile
        label={intl.formatMessage(figureNames.gross)}
        figure={total && amount(total.gross)}
        caption={
          total &&
          intl.formatMessage(captions.gross, { cost: amount(total.cost) })
        }
      />
      <MetricTile
        label={intl.formatMessage(messages.costs)}
        figure={total && amount(total.drawer + total.entered)}
        caption={
          total &&
          intl.formatMessage(captions.costs, {
            drawer: amount(total.drawer),
            entered: amount(total.entered),
          })
        }
      />
      <MetricTile
        label={intl.formatMessage(figureNames.net)}
        figure={total && amount(total.net)}
        caption={total && describeNet(total)}
      />
    </MetricTiles>
  );

  function describeNet({ uncosted }: ProfitFigures) {
    if (!isIncomplete) return intl.formatMessage(messages.netCaption);
    return uncosted > 0
      ? intl.formatMessage(incompleteCaption, { amount: amount(uncosted) })
      : intl.formatMessage(messages.incomplete);
  }
}
