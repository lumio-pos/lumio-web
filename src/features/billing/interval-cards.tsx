import type { UseQueryResult } from "@tanstack/react-query";
import { type ReactNode, useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import type {
  BillingInterval,
  PlanPrice,
  PlanPriceBody,
  Session,
  Subscription,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { hasFailed } from "../../lib/query-state.ts";
import cardStyles from "./card.module.css";
import { ChangeInterval } from "./change-interval.tsx";
import styles from "./interval-cards.module.css";
import type { OpenInvoice } from "./status-texts.ts";

const messages = defineMessages({
  label: { id: "billing.interval.label", defaultMessage: "Cara bayar" },
  monthly: { id: "billing.interval.monthly", defaultMessage: "Bulanan" },
  yearly: { id: "billing.interval.yearly", defaultMessage: "Tahunan" },
  perMonth: {
    id: "billing.interval.perMonth",
    defaultMessage: "per outlet per bulan",
  },
  perYear: {
    id: "billing.interval.perYear",
    defaultMessage: "per outlet per tahun",
  },
  first: {
    id: "billing.interval.first",
    defaultMessage: "Tagihan pertama memakai bulanan kalau kamu belum memilih.",
  },
  next: {
    id: "billing.interval.next",
    defaultMessage:
      "Ganti cara bayar berlaku untuk tagihan berikutnya, termasuk yang belum dibayar.",
  },
  forbidden: {
    id: "billing.interval.forbidden",
    defaultMessage:
      "Hanya peran yang boleh mengatur langganan yang bisa mengganti cara bayar.",
  },
  noPrice: {
    id: "billing.interval.noPrice",
    defaultMessage: "Harga belum bisa dimuat.",
  },
  retry: { id: "billing.interval.retry", defaultMessage: "Coba lagi" },
});
const savingMessage = defineMessage<{ months: number }>({
  id: "billing.interval.saving",
  defaultMessage: "Hemat {months, number} bulan",
});

export type IntervalCardsProps = {
  session: Session;
  subscription: Subscription;
  openInvoice: OpenInvoice;
  plan: UseQueryResult<PlanPriceBody>;
  onRetry: () => void;
};

/** What one outlet costs by the month and by the year, and which one counts. */
export function IntervalCards({
  session,
  subscription: { billingInterval, currentPeriodStart },
  openInvoice,
  plan,
  onRetry,
}: IntervalCardsProps) {
  const intl = useIntl();
  const noPriceId = useId();
  const [wanted, setWanted] = useState<BillingInterval>();
  const price = plan.data?.result;
  const months = price && savedMonths(price);
  const mayChange = session.permissions.includes("billing.manage");
  return (
    <div className={styles.interval}>
      <OptionCards
        label={intl.formatMessage(messages.label)}
        // A business that has not chosen yet pays by the month.
        value={billingInterval ?? "monthly"}
        isReadOnly={!mayChange || !price}
        onChange={(id) => setWanted(id === "yearly" ? id : "monthly")}
        description={describeChange()}
        options={[
          {
            id: "monthly",
            title: intl.formatMessage(messages.monthly),
            figure: price && formatRupiah(intl, price.monthlyPerOutlet),
            description: intl.formatMessage(messages.perMonth),
          },
          {
            id: "yearly",
            title: intl.formatMessage(messages.yearly),
            figure: price && formatRupiah(intl, price.yearlyPerOutlet),
            description: intl.formatMessage(messages.perYear),
            badge: months
              ? intl.formatMessage(savingMessage, { months })
              : undefined,
          },
        ]}
      />
      {hasFailed(plan) && (
        <div role="status" className={styles.noPrice}>
          <span id={noPriceId} className="lumio-text-body-m">
            <FormattedMessage {...messages.noPrice} />
          </span>
          <Button
            variant="ghost"
            size="small"
            isPending={plan.isFetching}
            aria-describedby={noPriceId}
            onPress={onRetry}
          >
            <FormattedMessage {...messages.retry} />
          </Button>
        </div>
      )}
      {wanted && price && (
        <ChangeInterval
          session={session}
          interval={wanted}
          price={price}
          openInvoice={openInvoice}
          onClose={() => setWanted(undefined)}
        />
      )}
    </div>
  );

  function describeChange(): ReactNode {
    if (!mayChange) {
      return (
        // Not as pale as the rest of a locked group: it says who can help.
        <span className={cardStyles.secondary}>
          <FormattedMessage {...messages.forbidden} />
        </span>
      );
    }
    if (!price) return undefined;
    const isFirstToCome = !openInvoice && currentPeriodStart === null;
    return intl.formatMessage(
      billingInterval === null && isFirstToCome
        ? messages.first
        : messages.next,
    );
  }
}

/** How many whole months a year costs less than twelve single months. */
function savedMonths({ monthlyPerOutlet, yearlyPerOutlet }: PlanPrice): number {
  return Math.max(
    0,
    Math.floor((12 * monthlyPerOutlet - yearlyPerOutlet) / monthlyPerOutlet),
  );
}
