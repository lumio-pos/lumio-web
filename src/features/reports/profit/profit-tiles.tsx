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
};

export function ProfitTiles({ total }: ProfitTilesProps) {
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
    return uncosted > 0
      ? intl.formatMessage(incompleteCaption, { amount: amount(uncosted) })
      : intl.formatMessage(messages.netCaption);
  }
}
