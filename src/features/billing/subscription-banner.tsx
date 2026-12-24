import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useListInvoices } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  SubscriptionStatus,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatTime } from "../../lib/format.ts";
import {
  billZone,
  formatBillDate,
  formatLastDay,
  isBilledAhead,
} from "./billing-dates.ts";
import { isPastDue } from "./status-texts.ts";

const messages = defineMessages({
  name: { id: "billing.shell.name", defaultMessage: "Status langganan" },
  view: { id: "billing.shell.view", defaultMessage: "Lihat tagihan" },
  pay: { id: "billing.shell.pay", defaultMessage: "Bayar tagihan" },
});
const texts = defineMessages<
  Record<
    | "trial"
    | "grace"
    | "graceWithoutInvoice"
    | "graceForOthers"
    | "readOnly"
    | "readOnlyForOthers",
    { date: string }
  >
>({
  trial: {
    id: "billing.shell.trial",
    defaultMessage:
      "Masa coba selesai {date}. Bayar tagihan pertama supaya kasir tetap bisa jualan.",
  },
  grace: {
    id: "billing.shell.grace",
    defaultMessage:
      "Masa tenggang sampai {date}. Bayar tagihan supaya kasir tetap bisa jualan setelah tanggal itu.",
  },
  graceWithoutInvoice: {
    id: "billing.shell.graceWithoutInvoice",
    defaultMessage:
      "Masa tenggang sampai {date}. Kasir masih bisa jualan sampai tanggal itu.",
  },
  graceForOthers: {
    id: "billing.shell.graceForOthers",
    defaultMessage:
      "Masa tenggang sampai {date}. Minta pemilik usaha membayar langganan.",
  },
  readOnly: {
    id: "billing.shell.readOnly",
    defaultMessage:
      "Jualan diblokir sejak {date}. Laporan tetap bisa dibuka; perubahan data ditutup.",
  },
  readOnlyForOthers: {
    id: "billing.shell.readOnlyForOthers",
    defaultMessage:
      "Jualan diblokir sejak {date}. Minta pemilik usaha membayar langganan.",
  },
});
const todayMessage = defineMessage<{ time: string }>({
  id: "billing.shell.today",
  defaultMessage: "hari ini pukul {time}",
});

const tones = {
  trial: "neutral",
  grace: "warning",
  read_only: "error",
} as const;

/** Stands above every page while the business has to pay. */
export function SubscriptionBanner({ session }: { session: Session }) {
  const intl = useIntl();
  const now = Date.now();
  const { state, stateEndsAt } = session.subscriptionStatus;
  const canView = session.permissions.includes("billing.view");
  const isLate = isPastDue(session.subscriptionStatus);
  // A trial stays one after its first invoice is paid, so the state alone would
  // ask for the money again.
  const isTrialBilled = state === "trial" && isBilledAhead(stateEndsAt, now);
  const invoices = useListInvoices(
    { status: "open", pageSize: 1 },
    {
      query: {
        enabled: canView && (isLate || isTrialBilled),
        // The page Langganan can learn of a payment while this does not show.
        gcTime: 0,
      },
    },
  );
  // Not `isSuccess`: what is known stays known when the next answer fails.
  const hasOpenInvoice = invoices.data && invoices.data.result.length > 0;

  if (state === "active" || (state === "trial" && !hasOpenInvoice)) return null;
  const isPaying = isLate && hasOpenInvoice !== false;
  return (
    <section aria-label={intl.formatMessage(messages.name)}>
      <StatusBanner
        tone={tones[state]}
        isStatic
        action={
          canView && (
            <ButtonLink variant="secondary" to="/billing">
              <FormattedMessage
                {...(isPaying ? messages.pay : messages.view)}
              />
            </ButtonLink>
          )
        }
      >
        {describe()}
      </StatusBanner>
    </section>
  );

  function describe(): string {
    if (state === "read_only") {
      return intl.formatMessage(
        canView ? texts.readOnly : texts.readOnlyForOthers,
        { date: formatStart(intl, session.subscriptionStatus, now) },
      );
    }
    const date = formatLastDay(intl, stateEndsAt);
    if (state === "trial") return intl.formatMessage(texts.trial, { date });
    if (!canView) return intl.formatMessage(texts.graceForOthers, { date });
    return intl.formatMessage(
      isPaying ? texts.grace : texts.graceWithoutInvoice,
      { date },
    );
  }
}

/**
 * "8 Jan 2027", or "hari ini pukul 13.00" on the day itself. It names the zone
 * when the browser has another time.
 */
function formatStart(
  intl: IntlShape,
  { changedAt }: SubscriptionStatus,
  now: number,
): string {
  const here = { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const isToday = [billZone, here].every(
    (zone) => intl.formatDate(changedAt, zone) === intl.formatDate(now, zone),
  );
  if (!isToday) return formatBillDate(intl, changedAt);
  const hasZoneLabel =
    formatTime(intl, changedAt, billZone) !== formatTime(intl, changedAt, here);
  return intl.formatMessage(todayMessage, {
    time: formatTime(intl, changedAt, { ...billZone, hasZoneLabel }),
  });
}
