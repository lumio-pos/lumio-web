import { Fragment } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Card } from "../../../components/ui/card/card.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type {
  Outlet,
  Sale,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatDate, formatRupiah, formatTime } from "../../../lib/format.ts";
import { Amount, AmountList } from "../amount-list.tsx";
import { zoneOf } from "./outlet-zone.ts";
import styles from "./receipt-page.module.css";
import { refundableAmount } from "./refund-rules.ts";

const messages = defineMessages({
  title: {
    id: "reports.receipt.payments.title",
    defaultMessage: "Pembayaran",
  },
  reference: {
    id: "reports.receipt.payments.reference",
    defaultMessage: "No. referensi",
  },
  change: {
    id: "reports.receipt.payments.change",
    defaultMessage: "Kembalian",
  },
  refunded: {
    id: "reports.receipt.payments.refunded",
    defaultMessage: "Sudah direfund",
  },
  refundable: {
    id: "reports.receipt.payments.refundable",
    defaultMessage: "Bisa direfund",
  },
});
const datesMessage = defineMessage<{
  date: string;
  day: string;
  time: string;
}>({
  id: "reports.receipt.payments.dates",
  defaultMessage: "Hari bisnis {date} · masuk ke server {day} {time}",
});

type ReceiptPaymentsProps = {
  sale: Sale | undefined;
  /** Where it was sold. */
  outlet: Outlet | undefined;
};

/** How the sale was paid, and how much of it was and can be paid back. */
export function ReceiptPayments({ sale, outlet }: ReceiptPaymentsProps) {
  const intl = useIntl();
  return (
    <Card title={intl.formatMessage(messages.title)}>
      {sale && outlet ? (
        renderPayments(sale, outlet)
      ) : (
        <div aria-busy className={styles.loading}>
          <SkeletonBar width={220} />
          <SkeletonBar width={160} />
          <SkeletonBar width={200} />
        </div>
      )}
    </Card>
  );

  function renderPayments(sold: Sale, { timeZone }: Outlet) {
    const refunded = sold.refunds.reduce(
      (sum, { totalAmount }) => sum + totalAmount,
      0,
    );
    const { receivedAt } = sold;
    return (
      <>
        <AmountList>
          {sold.tenders.map(({ id, name, amount, referenceNumber }) => (
            <Fragment key={id}>
              <Amount label={name}>{formatRupiah(intl, amount)}</Amount>
              {referenceNumber && (
                <Amount label={intl.formatMessage(messages.reference)}>
                  {referenceNumber}
                </Amount>
              )}
            </Fragment>
          ))}
          <Amount label={intl.formatMessage(messages.change)}>
            {formatRupiah(intl, sold.changeAmount)}
          </Amount>
          <Amount isTotal label={intl.formatMessage(messages.refunded)}>
            {formatRupiah(intl, refunded)}
          </Amount>
          <Amount label={intl.formatMessage(messages.refundable)}>
            {formatRupiah(intl, refundableAmount(sold))}
          </Amount>
        </AmountList>
        <p className={`lumio-text-caption ${styles.note}`}>
          <FormattedMessage
            {...datesMessage}
            values={{
              date: formatDate(intl, sold.businessDate),
              day: intl.formatDate(receivedAt, {
                timeZone,
                day: "numeric",
                month: "short",
              }),
              time: formatTime(
                intl,
                receivedAt,
                zoneOf(intl, receivedAt, timeZone),
              ),
            }}
          />
        </p>
      </>
    );
  }
}
