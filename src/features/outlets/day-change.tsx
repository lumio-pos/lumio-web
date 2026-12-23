import { useSyncExternalStore } from "react";
import {
  defineMessage,
  defineMessages,
  type IntlShape,
  useIntl,
} from "react-intl";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";
import {
  businessDateAt,
  businessDayChangeAt,
} from "../../lib/business-date.ts";
import { formatDate } from "../../lib/format.ts";
import { formatCutoff, waitingChangeOf } from "./business-day.ts";

type Start = { date: string; time: string };

const messages = defineMessages<{ planned: Start; waiting: Start }>({
  planned: {
    id: "outlets.dayChange.planned",
    defaultMessage:
      "Berlaku mulai {date} pukul {time}. Penjualan sebelumnya tetap di tanggalnya.",
  },
  waiting: {
    id: "outlets.dayChange.waiting",
    defaultMessage:
      "Perubahan terakhir berlaku mulai {date} pukul {time}. Penjualan sebelumnya tetap di tanggalnya.",
  },
});
const nextDayMessage = defineMessage({
  id: "outlets.dayChange.nextDay",
  defaultMessage:
    "Berlaku mulai pergantian hari berikutnya. Penjualan sebelumnya tetap di tanggalnya.",
});

type DayChangeProps = {
  /** As it was saved last. */
  outlet: Outlet;
  /** What the form holds now. */
  chosen: Pick<Outlet, "timeZone" | "businessDayCutoff">;
};

/** From when another zone or cut-off counts, told before it is saved. */
export function DayChange({ outlet, chosen }: DayChangeProps) {
  const intl = useIntl();
  // From the clock, because a form can stay open past a change of day.
  const waiting = useSyncExternalStore(subscribeToClock, () =>
    waitingChangeOf(outlet),
  );
  const start = useSyncExternalStore(subscribeToClock, () =>
    businessDayChangeAt(new Date(), outlet, chosen).getTime(),
  );
  const isEdited =
    chosen.timeZone !== outlet.timeZone ||
    chosen.businessDayCutoff !== outlet.businessDayCutoff;
  if (!isEdited && waiting === undefined) return null;
  return (
    <StatusBanner tone="neutral" isStatic>
      {renderText()}
    </StatusBanner>
  );

  function renderText() {
    if (waiting === undefined) {
      return intl.formatMessage(
        messages.planned,
        describeStart(intl, new Date(start), chosen),
      );
    }
    // The API gives the new values only, and the date needs those in force.
    if (isEdited) return intl.formatMessage(nextDayMessage);
    return intl.formatMessage(
      messages.waiting,
      describeStart(intl, new Date(waiting), outlet),
    );
  }
}

function describeStart(
  intl: IntlShape,
  start: Date,
  day: DayChangeProps["chosen"],
): Start {
  return {
    date: formatDate(intl, businessDateAt(start, day)),
    time: formatCutoff(day.businessDayCutoff),
  };
}

function subscribeToClock(onTick: () => void) {
  const timer = setInterval(onTick, 1000);
  return () => clearInterval(timer);
}
