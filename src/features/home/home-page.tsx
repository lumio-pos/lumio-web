import { defineMessages, useIntl } from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";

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

export function HomePage() {
  const intl = useIntl();
  const now = new Date();
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        title={intl.formatMessage(greetingAt(now.getHours()))}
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
