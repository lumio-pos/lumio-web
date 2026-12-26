import { useQuery } from "@tanstack/react-query";
import { defineMessages, type IntlShape } from "react-intl";
import type {
  Discount,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { businessDateAt, todayRange } from "../../lib/business-date.ts";
import { formatDate, formatDates } from "../../lib/format.ts";
import { outletsQuery } from "../../lib/outlets.ts";

const messages = defineMessages<{
  from: { date: string };
  until: { date: string };
}>({
  from: { id: "discounts.days.from", defaultMessage: "Mulai {date}" },
  until: { id: "discounts.days.until", defaultMessage: "Sampai {date}" },
});

export type Days = Pick<Discount, "startsOn" | "endsOn">;

/** Such as "20–31 Des 2026". Undefined for a discount without a limit. */
export function formatDiscountDays(
  intl: IntlShape,
  { startsOn, endsOn }: Days,
): string | undefined {
  if (startsOn && endsOn) return formatDates(intl, startsOn, endsOn);
  if (startsOn) {
    return intl.formatMessage(messages.from, {
      date: formatDate(intl, startsOn),
    });
  }
  if (endsOn) {
    return intl.formatMessage(messages.until, {
      date: formatDate(intl, endsOn),
    });
  }
  return undefined;
}

/** The first and the last date that the outlets call today. */
export type Today = ReturnType<typeof todayRange>;

/**
 * The API leaves a discount on after its last day. It waits only while it has
 * started in no outlet, and is over only when it is over in all of them.
 */
export function discountStatus(
  { isActive, startsOn, endsOn }: Days & Pick<Discount, "isActive">,
  today: Today,
): "active" | "inactive" | "waiting" | "over" {
  if (!isActive) return "inactive";
  if (startsOn && startsOn > today.to) return "waiting";
  if (endsOn && endsOn < today.from) return "over";
  return "active";
}

// The last and the first outlets that can start a day, whatever their cut-off.
const endsOfCountry: Pick<Outlet, "timeZone" | "businessDayCutoff">[] = [
  { timeZone: "Asia/Jakarta", businessDayCutoff: "23:59" },
  { timeZone: "Asia/Jayapura", businessDayCutoff: "00:00" },
];

/**
 * Reads the outlets only when a discount has days. Without them, and for a role
 * that may not see them, the dates of the whole country stand in.
 */
export function useOutletsToday(
  session: Session,
  discounts: Discount[] | undefined,
): Today {
  const hasDays = discounts?.some(({ startsOn, endsOn }) => startsOn || endsOn);
  const { data = [] } = useQuery({
    ...outletsQuery(session),
    enabled: hasDays === true && session.permissions.includes("outlets.view"),
  });
  const selling = data.filter(({ isActive }) => isActive);
  const now = new Date();
  return todayRange(
    (selling.length > 0 ? selling : endsOfCountry).map((outlet) => ({
      today: businessDateAt(now, outlet),
    })),
  );
}
