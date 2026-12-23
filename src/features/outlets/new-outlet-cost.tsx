import { defineMessages, type IntlShape, useIntl } from "react-intl";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import {
  useGetBillingPlan,
  useGetSubscription,
} from "../../lib/api/generated/endpoints.ts";
import type {
  PlanPrice,
  Session,
  Subscription,
} from "../../lib/api/generated/model/index.valibot.ts";
import { businessDateAt } from "../../lib/business-date.ts";
import { formatDate, formatRupiah } from "../../lib/format.ts";

type Values = { interval: string; price: string; date: string };

const messages = defineMessages<{
  title: { interval: string };
  paid: Omit<Values, "date">;
  grace: Omit<Values, "date">;
  trial: Values;
}>({
  title: {
    id: "outlets.cost.title",
    defaultMessage:
      "Menambah tagihan {interval, select, yearly {tahunan} other {bulanan}}",
  },
  paid: {
    id: "outlets.cost.paid",
    defaultMessage:
      "{price} per {interval, select, yearly {tahun} other {bulan}}, dihitung per hari di tagihan berikutnya.",
  },
  grace: {
    id: "outlets.cost.grace",
    defaultMessage:
      "{price} per {interval, select, yearly {tahun} other {bulan}}, ikut di tagihan berikutnya.",
  },
  trial: {
    id: "outlets.cost.trial",
    defaultMessage:
      "Mulai {date}, outlet ini {price} per {interval, select, yearly {tahun} other {bulan}}.",
  },
});
const plainMessages = defineMessages({
  title: {
    id: "outlets.cost.plainTitle",
    defaultMessage: "Menambah tagihan",
  },
  text: {
    id: "outlets.cost.plainText",
    defaultMessage: "Outlet ini ikut dihitung di tagihan berikutnya.",
  },
  trialTitle: {
    id: "outlets.cost.trialTitle",
    defaultMessage: "Gratis selama masa coba",
  },
});

/**
 * What one more outlet does to the bill. The price never holds up the form
 * around it: until it is there, and for a role that may not see it, the text
 * does without.
 */
export function NewOutletCost({ session }: { session: Session }) {
  const intl = useIntl();
  const canView = session.permissions.includes("billing.view");
  const plan = useGetBillingPlan({
    query: { enabled: canView, staleTime: 5 * 60 * 1000 },
  });
  const subscription = useGetSubscription({ query: { enabled: canView } });
  const { title, text } =
    canView && plan.data && subscription.data
      ? describeCost(intl, plan.data.result, subscription.data.result)
      : {
          title: intl.formatMessage(plainMessages.title),
          text: intl.formatMessage(plainMessages.text),
        };
  return (
    <StatusBanner tone="neutral" title={title} isStatic>
      {text}
    </StatusBanner>
  );
}

function describeCost(
  intl: IntlShape,
  { monthlyPerOutlet, yearlyPerOutlet }: PlanPrice,
  { status, billingInterval, trialEndsAt }: Subscription,
) {
  // A business that has not chosen yet pays by the month.
  const interval = billingInterval ?? "monthly";
  const price = formatRupiah(
    intl,
    interval === "yearly" ? yearlyPerOutlet : monthlyPerOutlet,
  );
  if (status.state === "trial") {
    // The dates of a bill are written in one zone, wherever the outlets are.
    const date = businessDateAt(new Date(trialEndsAt), {
      timeZone: "Asia/Jakarta",
      businessDayCutoff: "00:00",
    });
    return {
      title: intl.formatMessage(plainMessages.trialTitle),
      text: intl.formatMessage(messages.trial, {
        date: formatDate(intl, date),
        price,
        interval,
      }),
    };
  }
  return {
    title: intl.formatMessage(messages.title, { interval }),
    text: intl.formatMessage(
      status.state === "grace" ? messages.grace : messages.paid,
      { price, interval },
    ),
  };
}
