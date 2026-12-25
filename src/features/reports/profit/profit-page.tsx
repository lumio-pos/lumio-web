import { useQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Toolbar } from "../../../components/layout/toolbar.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { formatOutletTime, formatRupiah } from "../../../lib/format.ts";
import { NoSales } from "../no-sales.tsx";
import { ReportDates } from "../report-dates.tsx";
import { ReportFrame, type ReportPageProps } from "../report-frame.tsx";
import { datesAt, useReportView } from "../report-view.ts";
import styles from "./profit-page.module.css";
import { ProfitTable } from "./profit-table.tsx";
import { ProfitTiles } from "./profit-tiles.tsx";
import { profitQuery, toDays, toFigures } from "./profit.ts";

const messages = defineMessages({
  failed: {
    id: "reports.profit.failed",
    defaultMessage: "Laporan laba belum bisa dibuka",
  },
  incompleteTitle: {
    id: "reports.profit.incomplete.title",
    defaultMessage: "Laba belum lengkap",
  },
  // Refunds outweigh the sales, or the two are equal.
  incompleteText: {
    id: "reports.profit.incomplete.noAmount",
    defaultMessage:
      "Ada transaksi yang modalnya tidak diketahui. Transaksi itu tidak dihitung dalam laba, jadi laba sebenarnya belum diketahui sepenuhnya.",
  },
  fullOnDate: {
    id: "reports.profit.fullOnDate",
    defaultMessage:
      "Biaya toko dihitung penuh di tanggalnya, jadi hari bayar sewa bisa tampak rugi. Lihat laba per bulan supaya lebih pas.",
  },
  withoutBusiness: {
    id: "reports.profit.withoutBusiness",
    defaultMessage: "Biaya untuk seluruh usaha hanya dihitung di Semua outlet.",
  },
});
const messagesWithValues = defineMessages<{
  dataAsOf: { time: string };
  dataAsOfToday: { time: string };
}>({
  dataAsOf: {
    id: "reports.profit.dataAsOf",
    defaultMessage: "Data per {time}",
  },
  dataAsOfToday: {
    id: "reports.profit.dataAsOf.today",
    defaultMessage: "Data per {time} · hari ini masih berjalan",
  },
});
const incompleteMessage = defineMessage<{ amount: string }>({
  id: "reports.profit.incomplete.text",
  defaultMessage:
    "Ada penjualan {amount} yang modalnya tidak diketahui. Jumlah itu tidak dihitung sebagai laba, jadi laba sebenarnya belum diketahui sepenuhnya.",
});

/** What the outlets earned on each business day, after the costs of the shop. */
export function ProfitPage({
  session,
  filters,
  onFilterChange,
}: ReportPageProps) {
  const intl = useIntl();
  const titleId = useId();
  const datesRef = useRef<HTMLButtonElement>(null);
  const view = useReportView(session, filters);
  const { outlets = [] } = view;
  const profit = useQuery(profitQuery(session, view));
  const report = profit.data;
  // The clock of the server, because the one of a laptop can be wrong.
  const todays = report ? datesAt(new Date(report.dataAsOf), outlets) : [];
  const isEmpty = report?.rows.length === 0;
  const days = report && (isEmpty ? [] : toDays(report));
  const total = report && toFigures(report.grandTotals);
  // Of the days, because a refund on a later one can bring the total to zero.
  const isIncomplete =
    days?.some(({ figures }) => figures.uncosted !== 0) ?? false;

  return (
    <ReportFrame
      session={session}
      view={view}
      onFilterChange={onFilterChange}
      titleId={titleId}
      report={profit}
      failedTitle={intl.formatMessage(messages.failed)}
      toolbar={
        <Toolbar end={describeData()}>
          <ReportDates
            ref={datesRef}
            view={view}
            onFilterChange={onFilterChange}
          />
        </Toolbar>
      }
    >
      {!isEmpty && <ProfitTiles total={total} isIncomplete={isIncomplete} />}
      {total && isIncomplete && (
        <StatusBanner
          tone="warning"
          title={intl.formatMessage(messages.incompleteTitle)}
          isStatic
        >
          {total.uncosted > 0
            ? intl.formatMessage(incompleteMessage, {
                amount: formatRupiah(intl, total.uncosted),
              })
            : intl.formatMessage(messages.incompleteText)}
        </StatusBanner>
      )}
      <ProfitTable
        aria-labelledby={titleId}
        days={days}
        todays={todays}
        total={total}
        isIncomplete={isIncomplete}
      >
        <NoSales isAboutSeveral={outlets.length > 1} datesRef={datesRef} />
      </ProfitTable>
      <p className={`lumio-text-caption ${styles.note}`}>
        <FormattedMessage {...messages.fullOnDate} />
        {filters.outletId && session.hasAllOutlets && (
          <>
            {" "}
            <FormattedMessage {...messages.withoutBusiness} />
          </>
        )}
      </p>
    </ReportFrame>
  );

  function describeData(): string | undefined {
    if (!report) return undefined;
    const { businessDateFrom: from, businessDateTo: to, dataAsOf } = report;
    const isRunning = todays.some((today) => from <= today && today <= to);
    return intl.formatMessage(
      isRunning
        ? messagesWithValues.dataAsOfToday
        : messagesWithValues.dataAsOf,
      { time: formatOutletTime(intl, dataAsOf, outlets) },
    );
  }
}
