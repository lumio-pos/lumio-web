import { useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { formatRupiah } from "../../lib/format.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import styles from "./sales-chart-card.module.css";
import { SalesChart, SalesChartSkeleton } from "./sales-chart.tsx";
import { type SalesProps, sumLastSevenDays } from "./sales-summary.ts";

const messages = defineMessages({
  title: {
    id: "home.salesChart.title",
    defaultMessage: "Penjualan bersih 7 hari terakhir",
  },
  hoverNote: {
    id: "home.salesChart.hoverNote",
    defaultMessage:
      "Hari ini masih berjalan. Arahkan kursor ke batang untuk melihat angka per hari.",
  },
  tapNote: {
    id: "home.salesChart.tapNote",
    defaultMessage:
      "Hari ini masih berjalan. Ketuk batang untuk melihat angka per hari.",
  },
  emptyNote: {
    id: "home.salesChart.emptyNote",
    defaultMessage: "Belum ada penjualan 7 hari terakhir.",
  },
  failed: {
    id: "home.salesChart.failed",
    defaultMessage: "Penjualan belum bisa dibuka",
  },
});
const totalMessage = defineMessage<{ amount: string }>({
  id: "home.salesChart.total",
  defaultMessage: "Total {amount}",
});

export function SalesChartCard({ sales, outlets }: SalesProps) {
  const intl = useIntl();
  const titleId = useId();
  const { titleRef, retry } = useRetry([sales]);
  const week =
    sales.data && outlets && sumLastSevenDays(sales.data.rows, outlets);
  const isEmpty = week?.days.every(
    ({ netAmount, salesCount }) => netAmount === 0 && salesCount === 0,
  );
  return (
    <section
      aria-labelledby={titleId}
      aria-busy={!outlets || isLoading(sales)}
      className={styles.card}
    >
      <div className={styles.head}>
        <h2
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className={`lumio-text-title-m ${styles.title}`}
        >
          <FormattedMessage {...messages.title} />
        </h2>
        {!hasFailed(sales) && (
          <p className={`lumio-text-body-m ${styles.secondary}`}>
            {week ? (
              <FormattedMessage
                {...totalMessage}
                values={{ amount: formatRupiah(intl, week.totalAmount) }}
              />
            ) : (
              <SkeletonBar width={136} />
            )}
          </p>
        )}
      </div>
      {hasFailed(sales) ? (
        <div className={styles.failed}>
          <LoadFailed
            title={intl.formatMessage(messages.failed)}
            isRetrying={sales.isFetching}
            onRetry={() => void retry()}
          />
        </div>
      ) : (
        <>
          {week ? <SalesChart days={week.days} /> : <SalesChartSkeleton />}
          <p
            className={`lumio-text-caption ${styles.secondary} ${styles.note}`}
          >
            {isEmpty ? (
              <FormattedMessage {...messages.emptyNote} />
            ) : (
              <>
                <span className={styles.hoverNote}>
                  <FormattedMessage {...messages.hoverNote} />
                </span>
                <span className={styles.tapNote}>
                  <FormattedMessage {...messages.tapNote} />
                </span>
              </>
            )}
          </p>
        </>
      )}
    </section>
  );
}
