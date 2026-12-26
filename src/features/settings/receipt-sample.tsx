import {
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { formatRupiah } from "../../lib/format.ts";
import styles from "./receipt-sample.module.css";

const messages = defineMessages({
  moment: {
    id: "settings.receiptSample.moment",
    defaultMessage: "20 Des 2026 · 14.32 · A-0042",
  },
  coffee: {
    id: "settings.receiptSample.coffee",
    defaultMessage: "2× Es Kopi Susu",
  },
  croissant: {
    id: "settings.receiptSample.croissant",
    defaultMessage: "1× Croissant Cokelat",
  },
  subtotal: {
    id: "settings.receiptSample.subtotal",
    defaultMessage: "Subtotal",
  },
  tax: { id: "settings.receiptSample.tax", defaultMessage: "PBJT 10%" },
  total: { id: "settings.receiptSample.total", defaultMessage: "Total" },
  cash: { id: "settings.receiptSample.cash", defaultMessage: "Tunai" },
  change: { id: "settings.receiptSample.change", defaultMessage: "Kembali" },
  note: {
    id: "settings.receiptSample.note",
    defaultMessage: "Pratinjau perkiraan. Hasil cetak tergantung printer.",
  },
});

export type ReceiptTexts = {
  headerText: string | null;
  footerText: string | null;
};

/** Both texts as they are typed, around a sale that is always the same. */
export function ReceiptSample({ headerText, footerText }: ReceiptTexts) {
  return (
    <>
      <div className={`lumio-text-caption ${styles.paper}`}>
        {/* Blanks alone print nothing. */}
        {headerText?.trim() && <p className={styles.text}>{headerText}</p>}
        <p className={`${styles.text} ${styles.pale}`}>
          <FormattedMessage {...messages.moment} />
        </p>
        <dl className={styles.lines}>
          <Line name={messages.coffee} amount={40_000} />
          <Line name={messages.croissant} amount={25_000} />
        </dl>
        <dl className={styles.lines}>
          <Line name={messages.subtotal} amount={65_000} />
          <Line name={messages.tax} amount={6500} />
          <Line name={messages.total} amount={71_500} />
          <Line name={messages.cash} amount={100_000} isPale />
          <Line name={messages.change} amount={28_500} isPale />
        </dl>
        {footerText?.trim() && (
          <p className={`${styles.text} ${styles.footer}`}>{footerText}</p>
        )}
      </div>
      <p className={`lumio-text-caption ${styles.note}`}>
        <FormattedMessage {...messages.note} />
      </p>
    </>
  );
}

type LineProps = {
  name: MessageDescriptor;
  amount: number;
  isPale?: boolean;
};

function Line({ name, amount, isPale = false }: LineProps) {
  const intl = useIntl();
  return (
    <div className={styles.line}>
      <dt>
        <FormattedMessage {...name} />
      </dt>
      <dd className={`${styles.amount} ${isPale ? styles.pale : ""}`}>
        {formatRupiah(intl, amount)}
      </dd>
    </div>
  );
}
