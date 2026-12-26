import { type ReactNode, useId, useState } from "react";
import {
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import type {
  Invoice,
  PlanPrice,
  Subscription,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { opensRecord } from "../../lib/record-in-address.ts";
import { formatLastDay, formatNextInvoiceDate } from "./billing-dates.ts";
import cardStyles from "./card.module.css";
import styles from "./invoice-card.module.css";
import { isInvoiceLate, isPastDue } from "./status-texts.ts";
import { TransferDetails } from "./transfer-details.tsx";

const titles = defineMessages({
  open: {
    id: "billing.invoiceCard.open",
    defaultMessage: "Tagihan belum dibayar",
  },
  first: {
    id: "billing.invoiceCard.first",
    defaultMessage: "Tagihan pertama",
  },
  next: {
    id: "billing.invoiceCard.next",
    defaultMessage: "Tagihan berikutnya",
  },
  none: {
    id: "billing.invoiceCard.none",
    defaultMessage: "Belum ada tagihan",
  },
});
const messages = defineMessages({
  howToTransfer: {
    id: "billing.invoiceCard.howToTransfer",
    defaultMessage:
      "Tulis nomor tagihan di berita transfer. Statusnya jadi Lunas setelah tim Lumio menerima transfermu.",
  },
  view: {
    id: "billing.invoiceCard.view",
    defaultMessage: "Lihat tagihan",
  },
  copy: {
    id: "billing.invoiceCard.copy",
    defaultMessage: "Salin no. rekening",
  },
  copied: {
    id: "billing.invoiceCard.copied",
    defaultMessage: "No. rekening disalin",
  },
  copyFailed: {
    id: "billing.invoiceCard.copyFailed",
    defaultMessage: "Belum bisa disalin. Salin nomornya langsung dari layar.",
  },
  inPreparation: {
    id: "billing.invoiceCard.inPreparation",
    defaultMessage: "Tagihan sedang disiapkan.",
  },
  freeInTrial: {
    id: "billing.invoiceCard.freeInTrial",
    defaultMessage:
      "Tidak ada biaya selama masa coba, termasuk untuk outlet yang ditambah sekarang.",
  },
  newOutlets: {
    id: "billing.invoiceCard.newOutlets",
    defaultMessage: "Outlet yang ditambah di tengah periode dihitung per hari.",
  },
  countsOutlets: {
    id: "billing.invoiceCard.countsOutlets",
    defaultMessage: "Tagihan dihitung dari outlet yang aktif.",
  },
});
const messagesWithValues = defineMessages<{
  payBefore: { number: string; date: string };
  pastDue: { number: string; date: string };
  estimate: { count: number; interval: Invoice["billingInterval"] };
  comes: { date: string };
}>({
  payBefore: {
    id: "billing.invoiceCard.payBefore",
    defaultMessage: "{number} · bayar sebelum {date}",
  },
  pastDue: {
    id: "billing.invoiceCard.pastDue",
    defaultMessage: "{number} · lewat jatuh tempo {date}",
  },
  estimate: {
    id: "billing.invoiceCard.estimate",
    defaultMessage:
      "Perkiraan untuk {count, number} outlet per {interval, select, yearly {tahun} other {bulan}}.",
  },
  comes: {
    id: "billing.invoiceCard.comes",
    defaultMessage: "Terbit {date}.",
  },
});

type InvoiceCardProps = {
  subscription: Subscription;
  /** Null when none is open. */
  openInvoice: Invoice | null;
  /** Undefined when it cannot be read. */
  price: PlanPrice | undefined;
  now: number;
};

/** What to pay now, or else what comes next. */
export function InvoiceCard({
  subscription,
  openInvoice,
  price,
  now,
}: InvoiceCardProps) {
  const intl = useIntl();
  const { status } = subscription;
  if (openInvoice) {
    return (
      <OpenInvoice
        invoice={openInvoice}
        isLate={isInvoiceLate(status, openInvoice, now)}
      />
    );
  }
  if (isPastDue(status) || subscription.billableOutlets === 0) {
    return (
      <Frame
        title={titles.none}
        text={intl.formatMessage(
          subscription.billableOutlets === 0
            ? messages.countsOutlets
            : messages.inPreparation,
        )}
      />
    );
  }
  return <Estimate subscription={subscription} price={price} now={now} />;
}

type OpenInvoiceProps = { invoice: Invoice; isLate: boolean };

function OpenInvoice({ invoice, isLate }: OpenInvoiceProps) {
  const intl = useIntl();
  const { number, total, dueAt, transfer } = invoice;
  return (
    <Frame
      title={titles.open}
      amount={total}
      text={intl.formatMessage(
        isLate ? messagesWithValues.pastDue : messagesWithValues.payBefore,
        { number, date: formatLastDay(intl, dueAt) },
      )}
    >
      {transfer && (
        <>
          <TransferDetails transfer={transfer} />
          <p className={`lumio-text-caption ${cardStyles.secondary}`}>
            <FormattedMessage {...messages.howToTransfer} />
          </p>
        </>
      )}
      <OpenInvoiceActions invoice={invoice} />
    </Frame>
  );
}

function OpenInvoiceActions({ invoice }: { invoice: Invoice }) {
  const intl = useIntl();
  const showToast = useToast();
  const [hasFailed, setHasFailed] = useState(false);
  const { id, transfer } = invoice;

  async function copy(accountNumber: string) {
    try {
      // Written with blanks or dashes it is easier to read, but a banking app
      // can refuse them.
      await navigator.clipboard.writeText(accountNumber.replace(/\D/g, ""));
    } catch {
      setHasFailed(true);
      return;
    }
    setHasFailed(false);
    showToast(intl.formatMessage(messages.copied));
  }

  return (
    <>
      {hasFailed && (
        <StatusBanner tone="error">
          <FormattedMessage {...messages.copyFailed} />
        </StatusBanner>
      )}
      <div className={styles.actions}>
        <ButtonLink
          variant="secondary"
          to="/billing"
          search={{ invoiceId: id }}
          {...opensRecord}
        >
          <FormattedMessage {...messages.view} />
        </ButtonLink>
        {transfer && (
          <Button
            variant="secondary"
            onPress={() => void copy(transfer.accountNumber)}
          >
            <FormattedMessage {...messages.copy} />
          </Button>
        )}
      </div>
    </>
  );
}

type EstimateProps = {
  subscription: Subscription;
  price: PlanPrice | undefined;
  now: number;
};

/** What the next invoice comes to with the outlets of today. */
function Estimate({ subscription, price, now }: EstimateProps) {
  const intl = useIntl();
  const { billableOutlets: count, currentPeriodStart } = subscription;
  const interval = subscription.billingInterval ?? "monthly";
  const isFirst = currentPeriodStart === null;
  // A business can be suspended before its first payment and stay so for longer
  // than its trial.
  const isFree = isFirst && now < Date.parse(subscription.trialEndsAt);
  const date = formatNextInvoiceDate(intl, subscription, now);
  return (
    <Frame
      title={isFirst ? titles.first : titles.next}
      amount={
        price &&
        count *
          (interval === "yearly"
            ? price.yearlyPerOutlet
            : price.monthlyPerOutlet)
      }
      text={[
        price &&
          intl.formatMessage(messagesWithValues.estimate, { count, interval }),
        date
          ? intl.formatMessage(messagesWithValues.comes, { date })
          : intl.formatMessage(messages.inPreparation),
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <p className={`lumio-text-caption ${cardStyles.secondary}`}>
        <FormattedMessage
          {...(isFree ? messages.freeInTrial : messages.newOutlets)}
        />
      </p>
    </Frame>
  );
}

type FrameProps = {
  title: MessageDescriptor;
  amount?: number;
  text: string;
  children?: ReactNode;
};

function Frame({ title, amount, text, children }: FrameProps) {
  const intl = useIntl();
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cardStyles.card}>
      <div className={cardStyles.figure}>
        <h2 id={titleId} className={`lumio-text-label ${cardStyles.secondary}`}>
          <FormattedMessage {...title} />
        </h2>
        {amount !== undefined && (
          <p className="lumio-text-headline">{formatRupiah(intl, amount)}</p>
        )}
        <p className={`lumio-text-body-m ${cardStyles.secondary}`}>{text}</p>
      </div>
      {children}
    </section>
  );
}
