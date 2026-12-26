import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import type { DayCloseReport } from "../../../lib/api/generated/model/index.valibot.ts";
import { isRunning } from "./day-query.ts";
import { formatMoment } from "./moments.ts";

const messages = defineMessages({
  title: { id: "reports.notFinal.title", defaultMessage: "Belum final" },
  today: {
    id: "reports.notFinal.today",
    defaultMessage:
      "Hari ini masih berjalan. Angka bisa berubah sampai hari bisnis selesai dan semua tablet sinkron.",
  },
});
const reasonMessages = defineMessages<{
  untilSynced: { reasons: string };
  untilClosed: { reasons: string };
}>({
  untilSynced: {
    id: "reports.notFinal.untilSynced",
    defaultMessage: "{reasons}. Angka bisa berubah setelah tablet itu sinkron.",
  },
  untilClosed: {
    id: "reports.notFinal.untilClosed",
    defaultMessage: "{reasons}. Angka bisa berubah sampai shift itu ditutup.",
  },
});
const countMessages = defineMessages<{
  shifts: { count: number };
  tablets: { count: number };
}>({
  shifts: {
    id: "reports.notFinal.shiftCount",
    defaultMessage: "{count, number} shift masih tercatat buka",
  },
  tablets: {
    id: "reports.notFinal.tabletCount",
    defaultMessage: "{count, number} tablet belum sinkron",
  },
});
const shiftsMessage = defineMessage<{ names: string }>({
  id: "reports.notFinal.shifts",
  defaultMessage: "Shift {names} masih tercatat buka",
});
const atTillMessage = defineMessage<{ till: string }>({
  id: "reports.notFinal.atTill",
  defaultMessage: "di {till}",
});
const lastSyncMessage = defineMessage<{ till: string; time: string }>({
  id: "reports.notFinal.lastSync",
  defaultMessage: "{till} terakhir sinkron {time}",
});
const neverSyncedMessage = defineMessage<{ till: string }>({
  id: "reports.notFinal.neverSynced",
  defaultMessage: "{till} belum pernah sinkron",
});

/** More of a kind are only counted. */
const maxNames = 2;

/** Says why the figures of a day can still change. */
export function NotFinalBanner({ day }: { day: DayCloseReport }) {
  const intl = useIntl();
  if (day.isComplete) return null;
  return (
    <StatusBanner
      isStatic
      tone="warning"
      title={intl.formatMessage(messages.title)}
    >
      {isRunning(day) ? (
        <FormattedMessage {...messages.today} />
      ) : (
        explain(intl, day)
      )}
    </StatusBanner>
  );
}

function explain(
  intl: IntlShape,
  { shifts, devices, timeZone }: DayCloseReport,
): string {
  const openShifts = shifts.filter(({ status }) => status === "open");
  const lateTills = devices.filter((till) => till.mayHavePendingSales);
  const reasons: string[] = [];
  if (openShifts.length > maxNames) {
    reasons.push(
      intl.formatMessage(countMessages.shifts, { count: openShifts.length }),
    );
  } else if (openShifts.length > 0) {
    const names = openShifts.map(
      ({ openedBy, deviceName }) =>
        openedBy.name ??
        intl.formatMessage(atTillMessage, { till: deviceName }),
    );
    reasons.push(
      intl.formatMessage(shiftsMessage, { names: intl.formatList(names) }),
    );
  }
  if (lateTills.length > maxNames) {
    reasons.push(
      intl.formatMessage(countMessages.tablets, { count: lateTills.length }),
    );
  } else {
    for (const { deviceName: till, lastSyncAt } of lateTills) {
      reasons.push(
        lastSyncAt === null
          ? intl.formatMessage(neverSyncedMessage, { till })
          : intl.formatMessage(lastSyncMessage, {
              till,
              time: formatMoment(intl, lastSyncAt, timeZone),
            }),
      );
    }
  }
  return intl.formatMessage(
    lateTills.length > 0
      ? reasonMessages.untilSynced
      : reasonMessages.untilClosed,
    { reasons: intl.formatList(reasons) },
  );
}
