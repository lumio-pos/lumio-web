import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { defineMessages, useIntl } from "react-intl";
import { LoadFailed } from "../../../components/layout/load-failed.tsx";
import { Card } from "../../../components/ui/card/card.tsx";
import type {
  SalesSummaryReport,
  ShiftReport,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../../lib/format.ts";
import { hasFailed } from "../../../lib/query-state.ts";
import { Amount, AmountList } from "../amount-list.tsx";
import { figureNames } from "../sales-summary.ts";
import styles from "./cards.module.css";

const messages = defineMessages({
  title: {
    id: "reports.received.title",
    defaultMessage: "Diterima dan penjualan",
  },
  received: { id: "reports.received.received", defaultMessage: "Diterima" },
  why: {
    id: "reports.received.why",
    defaultMessage:
      "Diterima juga berisi uang titipan: uang pelanggan yang hanya lewat di toko, jadi tidak termasuk penjualan.",
  },
  whyOnDay: {
    id: "reports.received.whyOnDay",
    defaultMessage:
      "Diterima juga berisi uang titipan: uang pelanggan yang hanya lewat di toko, jadi tidak termasuk penjualan. Angka di kartu ini menurut tanggal transaksi, dan uang titipan yang kembali lewat refund di hari ini sudah dikurangi. Karena itu jumlahnya bisa beda dari Diterima.",
  },
  whyBelowZero: {
    id: "reports.received.whyBelowZero",
    defaultMessage:
      "Uang titipan minus karena di hari ini lebih banyak yang kembali ke pelanggan lewat refund daripada yang masuk. Uang ini hanya lewat di toko, jadi tidak termasuk penjualan.",
  },
  failed: {
    id: "reports.received.failed",
    defaultMessage: "Penjualan hari ini belum bisa dibuka",
  },
});

/**
 * Why a shift received more than it sold. Shows nothing without money that the
 * shop only hands on.
 */
export function ShiftReceivedCard({ report }: { report: ShiftReport }) {
  const intl = useIntl();
  const { totalAmount, passThroughAmount } = report;
  if (passThroughAmount === 0) return null;
  return (
    <ReceivedCard
      grossAmount={totalAmount}
      passThroughAmount={passThroughAmount}
      // Both are before refunds, so they add up to the payments of the shift.
      total={
        <Amount isTotal label={intl.formatMessage(messages.received)}>
          {formatRupiah(intl, totalAmount + passThroughAmount)}
        </Amount>
      }
      note={intl.formatMessage(messages.why)}
    />
  );
}

type DayReceivedCardProps = {
  /** Of this day and outlet. The report of the day itself has no sales. */
  sales: UseQueryResult<SalesSummaryReport>;
  onRetry: () => void;
};

/**
 * The same for a day, without a total: the sales report counts by other dates
 * than the report of the day, and takes off what came back.
 */
export function DayReceivedCard({ sales, onRetry }: DayReceivedCardProps) {
  const intl = useIntl();
  if (hasFailed(sales)) {
    return (
      <Card title={intl.formatMessage(messages.title)}>
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={sales.isFetching}
          onRetry={onRetry}
        />
      </Card>
    );
  }
  if (!sales.data) return null;
  const { totalAmount, passThroughAmount } = sales.data.grandTotals;
  if (passThroughAmount === 0) return null;
  return (
    <ReceivedCard
      grossAmount={totalAmount}
      passThroughAmount={passThroughAmount}
      note={intl.formatMessage(
        passThroughAmount < 0 ? messages.whyBelowZero : messages.whyOnDay,
      )}
    />
  );
}

type ReceivedCardProps = {
  grossAmount: number;
  passThroughAmount: number;
  total?: ReactNode;
  note: string;
};

function ReceivedCard({
  grossAmount,
  passThroughAmount,
  total,
  note,
}: ReceivedCardProps) {
  const intl = useIntl();
  return (
    <Card title={intl.formatMessage(messages.title)}>
      <AmountList>
        <Amount label={intl.formatMessage(figureNames.gross)}>
          {formatRupiah(intl, grossAmount)}
        </Amount>
        <Amount label={intl.formatMessage(figureNames.passThrough)}>
          {formatRupiah(intl, passThroughAmount)}
        </Amount>
        {total}
      </AmountList>
      <p className={`lumio-text-caption ${styles.note}`}>{note}</p>
    </Card>
  );
}
