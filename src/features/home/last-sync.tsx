import { defineMessages, FormattedMessage } from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import type { List } from "../../lib/api/all-pages.ts";
import type { Device } from "../../lib/api/generated/model/index.valibot.ts";
import { type Age, ageOf, isSilent, longestWaiting } from "./devices.ts";
import type { HomeOutlet } from "./outlets.ts";

const messages = defineMessages({
  noDevice: { id: "home.lastSync.noDevice", defaultMessage: "Belum ada" },
  never: { id: "home.lastSync.never", defaultMessage: "Belum pernah" },
  justNow: { id: "home.lastSync.justNow", defaultMessage: "Baru saja" },
});
const ageMessages = defineMessages<Record<Age["unit"], { count: number }>>({
  minutes: {
    id: "home.lastSync.minutes",
    defaultMessage: "{count, number} menit lalu",
  },
  hours: {
    id: "home.lastSync.hours",
    defaultMessage: "{count, number} jam lalu",
  },
  days: {
    id: "home.lastSync.days",
    defaultMessage: "{count, number} hari lalu",
  },
});

type LastSyncProps = {
  /** Of every outlet. Undefined when they could not be read. */
  devices: List<Device> | undefined;
  outlet: HomeOutlet;
  /** When they were read, by the clock of the server. */
  now: Date;
};

/** What stands in the column "Sinkron terakhir" for an outlet. */
export function LastSync({ devices, outlet, now }: LastSyncProps) {
  // The till that waits the longest can be on a page that was not read.
  if (!devices?.isComplete) return "–";

  const device = longestWaiting(devices.rows, outlet.id);
  if (device === undefined) {
    return (
      <Badge tone="neutral">
        <FormattedMessage {...messages.noDevice} />
      </Badge>
    );
  }
  const { lastSyncAt } = device;
  return (
    <Badge tone={isSilent(device, now) ? "warning" : "neutral"}>
      {lastSyncAt === null ? (
        <FormattedMessage {...messages.never} />
      ) : (
        <TimeAgo {...ageOf(Date.parse(lastSyncAt), now)} />
      )}
    </Badge>
  );
}

function TimeAgo({ unit, count }: Age) {
  if (unit === "minutes" && count === 0) {
    return <FormattedMessage {...messages.justNow} />;
  }
  return <FormattedMessage {...ageMessages[unit]} values={{ count }} />;
}
