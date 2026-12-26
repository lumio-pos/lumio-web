import { defineMessages, useIntl } from "react-intl";
import { Card } from "../../../components/ui/card/card.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type { DayCloseCashSummary } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../../lib/format.ts";
import { Amount, AmountList } from "../amount-list.tsx";
import styles from "./cards.module.css";

const messages = defineMessages({
  title: { id: "reports.cash.title", defaultMessage: "Kas" },
  openingFloat: {
    id: "reports.cash.openingFloat",
    defaultMessage: "Modal awal",
  },
  cashSales: {
    id: "reports.cash.cashSales",
    defaultMessage: "Penjualan tunai",
  },
  cashRefunds: {
    id: "reports.cash.cashRefunds",
    defaultMessage: "Refund tunai",
  },
  payIns: { id: "reports.cash.payIns", defaultMessage: "Kas masuk" },
  payOuts: { id: "reports.cash.payOuts", defaultMessage: "Kas keluar" },
  expected: { id: "reports.cash.expected", defaultMessage: "Seharusnya ada" },
  counted: { id: "reports.cash.counted", defaultMessage: "Dihitung" },
  difference: { id: "reports.cash.difference", defaultMessage: "Selisih" },
});

type CashCardProps = {
  /** Undefined while it loads. */
  cash: DayCloseCashSummary | undefined;
  /** Why there is no count, or what to do about a difference. */
  note: string | undefined;
};

/** What has to be in the drawer, and what was counted in it. */
export function CashCard({ cash, note }: CashCardProps) {
  const intl = useIntl();
  return (
    <Card title={intl.formatMessage(messages.title)}>
      <AmountList isBusy={!cash}>
        <Amount label={intl.formatMessage(messages.openingFloat)}>
          {format(cash?.openingFloat)}
        </Amount>
        <Amount label={intl.formatMessage(messages.cashSales)}>
          {format(cash?.breakdown.cashSales)}
        </Amount>
        <Amount label={intl.formatMessage(messages.cashRefunds)}>
          {format(cash?.breakdown.cashRefunds)}
        </Amount>
        <Amount label={intl.formatMessage(messages.payIns)}>
          {format(cash?.breakdown.payIns)}
        </Amount>
        <Amount label={intl.formatMessage(messages.payOuts)}>
          {format(cash?.breakdown.payOuts)}
        </Amount>
        <Amount isTotal label={intl.formatMessage(messages.expected)}>
          {format(cash?.expectedCash)}
        </Amount>
        <Amount label={intl.formatMessage(messages.counted)}>
          {format(cash?.countedCash)}
        </Amount>
        <Amount label={intl.formatMessage(messages.difference)}>
          {format(cash?.cashDifference, true)}
        </Amount>
      </AmountList>
      {note && <p className={`lumio-text-caption ${styles.note}`}>{note}</p>}
    </Card>
  );

  function format(amount: number | null | undefined, hasSign = false) {
    if (amount === undefined) return <SkeletonBar width={90} />;
    return amount === null ? "—" : formatRupiah(intl, amount, { hasSign });
  }
}
