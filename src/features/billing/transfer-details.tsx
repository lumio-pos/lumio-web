import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import type { InvoiceTransfer } from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { Facts } from "./facts.tsx";
import styles from "./transfer-details.module.css";

const messages = defineMessages({
  title: { id: "billing.transfer.title", defaultMessage: "Transfer ke" },
  bank: { id: "billing.transfer.bank", defaultMessage: "Bank" },
  accountNumber: {
    id: "billing.transfer.accountNumber",
    defaultMessage: "No. rekening",
  },
  accountHolder: {
    id: "billing.transfer.accountHolder",
    defaultMessage: "Atas nama",
  },
  reference: { id: "billing.transfer.reference", defaultMessage: "Berita" },
  amount: { id: "billing.transfer.amount", defaultMessage: "Jumlah" },
});

type TransferDetailsProps = {
  transfer: InvoiceTransfer;
  /** Left out where it stands right above. */
  amount?: number;
};

/** The bank account and the note of a transfer, each as the API has it. */
export function TransferDetails({ transfer, amount }: TransferDetailsProps) {
  const intl = useIntl();
  return (
    <div className={styles.box}>
      <h3 className={`lumio-text-label ${styles.title}`}>
        <FormattedMessage {...messages.title} />
      </h3>
      <Facts
        isBoxed
        items={[
          {
            label: intl.formatMessage(messages.bank),
            value: transfer.bankName,
          },
          {
            label: intl.formatMessage(messages.accountNumber),
            value: transfer.accountNumber,
          },
          {
            label: intl.formatMessage(messages.accountHolder),
            value: transfer.accountHolder,
          },
          {
            label: intl.formatMessage(messages.reference),
            value: transfer.reference,
          },
          ...(amount === undefined
            ? []
            : [
                {
                  label: intl.formatMessage(messages.amount),
                  value: formatRupiah(intl, amount),
                },
              ]),
        ]}
      />
    </div>
  );
}
