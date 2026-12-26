import { useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import cardStyles from "./card.module.css";
import { IntervalCards, type IntervalCardsProps } from "./interval-cards.tsx";
import { describeStatus } from "./status-texts.ts";

const states = defineMessages({
  trial: { id: "billing.status.trial", defaultMessage: "Masa coba" },
  active: { id: "billing.status.active", defaultMessage: "Aktif" },
  grace: { id: "billing.status.grace", defaultMessage: "Masa tenggang" },
  read_only: { id: "billing.status.readOnly", defaultMessage: "Tidak aktif" },
});
const tones = {
  trial: "neutral",
  active: "success",
  grace: "warning",
  read_only: "error",
} as const;

type StatusCardProps = IntervalCardsProps & { now: number };

/** Where the subscription stands, and how the business pays. */
export function StatusCard({ now, ...cardsProps }: StatusCardProps) {
  const { subscription, openInvoice } = cardsProps;
  const intl = useIntl();
  const titleId = useId();
  const { state } = subscription.status;
  const { headline, body } = describeStatus(
    intl,
    subscription,
    openInvoice,
    now,
  );
  return (
    <section aria-labelledby={titleId} className={cardStyles.card}>
      <div className={cardStyles.head}>
        <Badge tone={tones[state]}>
          <FormattedMessage {...states[state]} />
        </Badge>
        <h2 id={titleId} className="lumio-text-title-l">
          {headline}
        </h2>
        <p className={`lumio-text-body-m ${cardStyles.secondary}`}>{body}</p>
      </div>
      <IntervalCards {...cardsProps} />
    </section>
  );
}
