import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import statusError from "../../assets/status-error.svg";
import { Button } from "../ui/button/button.tsx";
import { Page } from "./page.tsx";
import { StateCard } from "./state-card.tsx";

const messages = defineMessages({
  documentTitle: { id: "app.documentTitle", defaultMessage: "Lumio" },
  title: { id: "app.error.title", defaultMessage: "Ada yang tidak beres" },
  description: {
    id: "app.error.description",
    defaultMessage:
      "Muat ulang halaman ini. Kalau masih terjadi, coba lagi nanti.",
  },
  reload: { id: "app.error.reload", defaultMessage: "Muat ulang halaman" },
});

/** Stands in for a page that broke or whose code did not load. */
export function PageCrashed() {
  const intl = useIntl();
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <StateCard
        illustration={statusError}
        title={intl.formatMessage(messages.title)}
        action={
          <Button onPress={() => window.location.reload()}>
            <FormattedMessage {...messages.reload} />
          </Button>
        }
      >
        <FormattedMessage {...messages.description} />
      </StateCard>
    </Page>
  );
}
