import type { UseQueryResult } from "@tanstack/react-query";
import { useId } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import { OptionCards } from "../../components/ui/option-cards/option-cards.tsx";
import type {
  PlanPrice,
  PlanPriceBody,
  Subscription,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatRupiah } from "../../lib/format.ts";
import { hasFailed } from "../../lib/query-state.ts";
import styles from "./interval-cards.module.css";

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

export type PlanProps = {
  plan: UseQueryResult<PlanPriceBody>;
  onRetry: () => void;
};
type IntervalCardsProps = PlanProps & {
  interval: Subscription["billingInterval"];
};

/** What one outlet costs by the month and by the year, and which one counts. */
export function IntervalCards({ interval, plan, onRetry }: IntervalCardsProps) {
  const intl = useIntl();
  const noPriceId = useId();
  const price = plan.data?.result;
  const months = price && savedMonths(price);
  return (
    <div className={styles.interval}>
      <OptionCards
        label={intl.formatMessage(messages.label)}
        // A business that has not chosen yet pays by the month.
        value={interval ?? "monthly"}
        isReadOnly
        // Locked, so it never changes.
        onChange={() => {}}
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
    </div>
  );
}

/** How many whole months a year costs less than twelve single months. */
function savedMonths({ monthlyPerOutlet, yearlyPerOutlet }: PlanPrice): number {
  return Math.max(
    0,
    Math.floor((12 * monthlyPerOutlet - yearlyPerOutlet) / monthlyPerOutlet),
  );
}
