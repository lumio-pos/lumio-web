import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import type { SupportAccessRequest } from "../../../lib/api/generated/model/index.valibot.ts";
import { dateAt } from "../../../lib/business-date.ts";
import {
  formatDate,
  formatShortDateTime,
  formatTime,
} from "../../../lib/format.ts";

/** The clock by which the page tells times. */
export type PageZone = { timeZone: string; hasZoneLabel: boolean };

const messages = defineMessages({
  ended: { id: "settings.support.status.ended", defaultMessage: "Diakhiri" },
  expired: {
    id: "settings.support.status.expired",
    defaultMessage: "24 jam habis",
  },
  refused: { id: "settings.support.status.refused", defaultMessage: "Ditolak" },
  unanswered: {
    id: "settings.support.status.unanswered",
    defaultMessage: "Tidak dijawab",
  },
  lumio: { id: "settings.support.status.lumio", defaultMessage: "Lumio" },
});
const sinceMessage = defineMessage<{ time: string }>({
  id: "settings.support.since",
  defaultMessage: "mulai {time}",
});

export function isOver({ state }: SupportAccessRequest): boolean {
  return state !== "waiting" && state !== "running";
}

type Outcome = {
  status: string;
  /** Who did it. Nobody did when a time ran out. */
  by?: string;
};

/** How a request that is over came to its end. */
export function outcomeOf(
  intl: IntlShape,
  request: SupportAccessRequest,
): Outcome {
  const { state, answeredByName, endedByName, endedAt, expiresAt } = request;
  const say = (status: keyof typeof messages, by?: string | null): Outcome => ({
    status: intl.formatMessage(messages[status]),
    by: by ?? undefined,
  });
  if (state === "refused") return say("refused", answeredByName);
  if (expiresAt === null) return say("unanswered");
  if (endedByName !== null) return say("ended", endedByName);
  return endedAt !== null && Date.parse(endedAt) < Date.parse(expiresAt)
    ? say("ended", intl.formatMessage(messages.lumio))
    : say("expired");
}

/** When the access began, or when it was asked for if it never did. */
function startOf({ requestedAt, answeredAt, expiresAt }: SupportAccessRequest) {
  return expiresAt !== null && answeredAt !== null ? answeredAt : requestedAt;
}

/** The date in the zone of the page, such as "2026-12-24". */
export function startDateOf(
  request: SupportAccessRequest,
  { timeZone }: PageZone,
): string {
  return dateAt(new Date(startOf(request)), timeZone);
}

/** "24 Des 2026" */
export function formatStartDate(
  intl: IntlShape,
  request: SupportAccessRequest,
  zone: PageZone,
): string {
  return formatDate(intl, startDateOf(request, zone));
}

/** "14.56–18.02", "mulai 14.56" while it runs, or "14.40" when it never did. */
export function formatHours(
  intl: IntlShape,
  request: SupportAccessRequest,
  zone: PageZone,
): string {
  const { state, endedAt, expiresAt } = request;
  const start = startOf(request);
  if (state === "running") {
    return intl.formatMessage(sinceMessage, {
      time: formatTime(intl, start, zone),
    });
  }
  if (expiresAt === null || endedAt === null) {
    return formatTime(intl, start, zone);
  }
  const { timeZone } = zone;
  return `${formatTime(intl, start, { timeZone })}–${formatTime(intl, endedAt, zone)}`;
}

/** "18.02", and "25 Des, 18.02" on another day than the one that is known. */
export function formatMoment(
  intl: IntlShape,
  instant: string,
  knownDate: string,
  zone: PageZone,
): string {
  return dateAt(new Date(instant), zone.timeZone) === knownDate
    ? formatTime(intl, instant, zone)
    : formatShortDateTime(intl, instant, zone);
}
