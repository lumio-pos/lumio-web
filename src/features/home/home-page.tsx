import { defineMessage, defineMessages, useIntl } from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { useDisplayName } from "../../lib/display-name.ts";

const messages = defineMessages({
  documentTitle: {
    id: "home.documentTitle",
    defaultMessage: "Beranda · Lumio",
  },
});
const greetings = defineMessages({
  morning: { id: "home.greeting.morning", defaultMessage: "Selamat pagi" },
  midday: { id: "home.greeting.midday", defaultMessage: "Selamat siang" },
  afternoon: { id: "home.greeting.afternoon", defaultMessage: "Selamat sore" },
  evening: { id: "home.greeting.evening", defaultMessage: "Selamat malam" },
});

const greetingWithName = defineMessage<{ greeting: string; name: string }>({
  id: "home.greeting.withName",
  defaultMessage: "{greeting}, {name}",
});

export function HomePage({ session }: { session: Session }) {
  const intl = useIntl();
  const { displayName } = useDisplayName(session);
  const now = new Date();
  const greeting = intl.formatMessage(greetingAt(now.getHours()));
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        title={
          displayName
            ? intl.formatMessage(greetingWithName, {
                greeting,
                name: shortName(displayName),
              })
            : greeting
        }
        subtitle={intl.formatDate(now, {
          weekday: "long",
          day: "numeric",
          month: "short",
          year: "numeric",
        })}
      />
    </Page>
  );
}

function greetingAt(hour: number) {
  if (hour < 4 || hour >= 18) return greetings.evening;
  if (hour < 11) return greetings.morning;
  if (hour < 15) return greetings.midday;
  return greetings.afternoon;
}

/** The first word, unless it is only a part of a name, like "M." or "Al". */
function shortName(name: string): string {
  const [first] = name.split(" ");
  const letters = first.match(/\p{L}/gu) ?? [];
  return letters.length >= 3 ? first : name;
}
