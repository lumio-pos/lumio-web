import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { formatRupiah, formatWeekday } from "../../lib/format.ts";
import { hasFailed } from "../../lib/query-state.ts";
import styles from "./kpi-tiles.module.css";
import { todayRange } from "./outlets.ts";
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

/** The sales of today in four figures, each with the one of a week ago. */
export function KpiTiles({ sales, outlets }: SalesProps) {
  const intl = useIntl();
  // The chart says so, with the only button for another try.
  if (hasFailed(sales)) return null;
  if (!sales.data || !outlets) {
    return (
      <dl aria-busy className={styles.tiles}>
        {tiles.map((tile) => (
          <Tile
            key={tile}
            label={messages[tile]}
            figure={<span className={styles.skeleton} />}
            comparison={<SkeletonBar width={120} />}
          />
        ))}
      </dl>
    );
  }

  const { rows } = sales.data;
  const today = figuresOf(intl, sumSales(rows, outlets, { daysAgo: 0 }));
  const weekAgo = figuresOf(intl, sumSales(rows, outlets, { daysAgo: 7 }));
  const weekday = formatWeekday(intl, todayRange(outlets).from);
  const isComparable = hasSales(rows, outlets);
  return (
    <dl className={styles.tiles}>
      {tiles.map((tile) => (
        <Tile
          key={tile}
          label={messages[tile]}
          // Intl writes a no-break space after "Rp". An amount that is too long
          // for the tile has to break there.
          figure={today[tile].replace(/\s/, " ")}
          comparison={
            isComparable
              ? intl.formatMessage(weekAgoMessage, {
                  weekday,
                  figure: weekAgo[tile],
                })
              : intl.formatMessage(messages.noSales)
          }
        />
      ))}
    </dl>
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

type TileProps = {
  label: MessageDescriptor;
  figure: ReactNode;
  comparison: ReactNode;
};

function Tile({ label, figure, comparison }: TileProps) {
  return (
    <div className={styles.tile}>
      <dt className={`lumio-text-body-m ${styles.secondary}`}>
        <FormattedMessage {...label} />
      </dt>
      <dd className={`lumio-text-headline ${styles.figure}`}>{figure}</dd>
      <dd className={`lumio-text-caption ${styles.secondary}`}>{comparison}</dd>
    </div>
  );
}
