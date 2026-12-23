import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import {
  type LayerProps,
  useLayer,
} from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import type { Invoice } from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import {
  formatBillDate,
  formatBillPeriod,
  formatLastDay,
} from "./billing-dates.ts";
import cardStyles from "./card.module.css";
import { Facts } from "./facts.tsx";
import { InvoiceBadge } from "./invoice-badge.tsx";
import { InvoiceLines } from "./invoice-lines.tsx";
import { TransferDetails } from "./transfer-details.tsx";

const messages = defineMessages({
  buyer: { id: "billing.invoice.buyer", defaultMessage: "Untuk" },
  taxId: { id: "billing.invoice.taxId", defaultMessage: "NPWP" },
  period: { id: "billing.invoice.period", defaultMessage: "Periode" },
  issued: { id: "billing.invoice.issued", defaultMessage: "Terbit" },
  reference: { id: "billing.invoice.reference", defaultMessage: "Referensi" },
  done: { id: "billing.invoice.done", defaultMessage: "Selesai" },
});
const messagesWithValues = defineMessages<{
  payBefore: { date: string };
  pastDue: { date: string };
  paidOn: { date: string };
  periodWithInterval: {
    period: string;
    interval: Invoice["billingInterval"];
  };
}>({
  payBefore: {
    id: "billing.invoice.payBefore",
    defaultMessage: "Bayar sebelum {date}",
  },
  pastDue: {
    id: "billing.invoice.pastDue",
    defaultMessage: "Lewat jatuh tempo {date}",
  },
  paidOn: {
    id: "billing.invoice.paidOn",
    defaultMessage: "Dibayar {date}",
  },
  periodWithInterval: {
    id: "billing.invoice.periodWithInterval",
    defaultMessage:
      "{period} · {interval, select, yearly {tahunan} other {bulanan}}",
  },
});

type InvoiceDrawerProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  invoice: Invoice;
  isLate: boolean;
};

/** One invoice with all its lines, beside the list. */
export function InvoiceDrawer({
  invoice,
  isLate,
  ...layerProps
}: InvoiceDrawerProps) {
  const intl = useIntl();
  const { number, status, total, transfer } = invoice;
  return (
    <Drawer {...layerProps} title={number} footer={<DoneButton />}>
      <div className={cardStyles.figure}>
        <InvoiceBadge status={status} />
        <p className="lumio-text-headline">{formatRupiah(intl, total)}</p>
        <p className={`lumio-text-body-m ${cardStyles.secondary}`}>
          {describePayment(intl, invoice, isLate)}
        </p>
      </div>
      <Facts items={listFacts(intl, invoice)} />
      <InvoiceLines invoice={invoice} />
      {transfer && <TransferDetails transfer={transfer} amount={total} />}
    </Drawer>
  );
}

function DoneButton() {
  const { close } = useLayer();
  return (
    <Button onPress={close}>
      <FormattedMessage {...messages.done} />
    </Button>
  );
}

function describePayment(
  intl: IntlShape,
  { paidAt, dueAt }: Invoice,
  isLate: boolean,
): string {
  const { paidOn, pastDue, payBefore } = messagesWithValues;
  return paidAt
    ? intl.formatMessage(paidOn, { date: formatBillDate(intl, paidAt) })
    : intl.formatMessage(isLate ? pastDue : payBefore, {
        date: formatLastDay(intl, dueAt),
      });
}

function listFacts(
  intl: IntlShape,
  invoice: Invoice,
): { label: string; value: string }[] {
  const { buyerName, buyerTaxId, billingInterval, issuedAt, paymentReference } =
    invoice;
  return [
    { message: messages.buyer, value: buyerName },
    { message: messages.taxId, value: buyerTaxId },
    {
      message: messages.period,
      value: intl.formatMessage(messagesWithValues.periodWithInterval, {
        period: formatBillPeriod(intl, invoice),
        interval: billingInterval,
      }),
    },
    { message: messages.issued, value: formatBillDate(intl, issuedAt) },
    { message: messages.reference, value: paymentReference },
  ].flatMap(({ message, value }) =>
    value === null ? [] : [{ label: intl.formatMessage(message), value }],
  );
}
