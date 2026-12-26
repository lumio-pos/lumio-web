import {
  defineMessage,
  defineMessages,
  type IntlShape,
  useIntl,
} from "react-intl";
import type {
  Invoice,
  InvoiceLine,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { describeCoveredDays, formatBillPeriod } from "./billing-dates.ts";
import styles from "./invoice-lines.module.css";

const messages = defineMessages({
  title: { id: "billing.lines.title", defaultMessage: "Rincian tagihan" },
  tax: { id: "billing.lines.tax", defaultMessage: "PPN" },
  total: { id: "billing.lines.total", defaultMessage: "Total" },
});
const messagesWithValues = defineMessages<{
  outlets: { count: number; price: string };
  days: { count: number };
  newOutlet: { period: string };
}>({
  outlets: {
    id: "billing.lines.outlets",
    defaultMessage: "{count, number} outlet × {price}",
  },
  days: {
    id: "billing.lines.days",
    defaultMessage: "1 outlet, {count, number} hari",
  },
  newOutlet: {
    id: "billing.lines.newOutlet",
    defaultMessage: "Outlet baru, {period}",
  },
});
// A text for each mode, so a new one of the API cannot show the wrong one.
const taxNotes: Record<Invoice["taxMode"], ReturnType<typeof defineMessage>> = {
  none: defineMessage({
    id: "billing.lines.noTax",
    defaultMessage: "Lumio belum memungut PPN",
  }),
};

/** What an invoice adds up. */
export function InvoiceLines({ invoice }: { invoice: Invoice }) {
  const intl = useIntl();
  return (
    <table
      aria-label={intl.formatMessage(messages.title)}
      className={styles.lines}
    >
      <tbody>
        {invoice.lines.map((line, index) => (
          <LineRow
            key={index}
            {...describeLine(intl, line, invoice)}
            amount={line.amount}
          />
        ))}
        <LineRow
          text={intl.formatMessage(messages.tax)}
          note={intl.formatMessage(taxNotes[invoice.taxMode])}
          amount={invoice.taxAmount}
        />
        <tr className="lumio-text-label">
          <th
            scope="row"
            className={`lumio-text-label ${styles.cell} ${styles.text}`}
          >
            {intl.formatMessage(messages.total)}
          </th>
          <td className={`${styles.cell} ${styles.amount}`}>
            {formatRupiah(intl, invoice.total)}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

type LineRowProps = { text: string; note: string; amount: number };

function LineRow({ text, note, amount }: LineRowProps) {
  const intl = useIntl();
  return (
    <tr className="lumio-text-body-m">
      <th
        scope="row"
        className={`lumio-text-body-m ${styles.cell} ${styles.text}`}
      >
        {text}
        <div className={`lumio-text-caption ${styles.secondary}`}>{note}</div>
      </th>
      <td className={`${styles.cell} ${styles.amount}`}>
        {formatRupiah(intl, amount)}
      </td>
    </tr>
  );
}

function describeLine(
  intl: IntlShape,
  { quantity, unitAmount, coveredFrom, coveredTo }: InvoiceLine,
  invoice: Invoice,
): { text: string; note: string } {
  const { outlets, days, newOutlet } = messagesWithValues;
  if (coveredFrom && coveredTo) {
    const { count, period } = describeCoveredDays(intl, coveredFrom, coveredTo);
    return {
      // Which outlet it is stands only in a sentence for the staff of Lumio.
      text: intl.formatMessage(days, { count }),
      note: intl.formatMessage(newOutlet, { period }),
    };
  }
  return {
    text: intl.formatMessage(outlets, {
      count: quantity,
      price: formatRupiah(intl, unitAmount),
    }),
    note: formatBillPeriod(intl, invoice),
  };
}
