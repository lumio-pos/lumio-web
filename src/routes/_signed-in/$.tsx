import { createFileRoute } from "@tanstack/react-router";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import emptySearch from "../../assets/empty-search.svg";
import { Page } from "../../components/layout/page.tsx";
import { StateCard } from "../../components/layout/state-card.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "app.notFound.documentTitle",
    defaultMessage: "Halaman tidak ditemukan · Lumio",
  },
  title: {
    id: "app.notFound.title",
    defaultMessage: "Halaman tidak ditemukan",
  },
  description: {
    id: "app.notFound.description",
    defaultMessage:
      "Tidak ada halaman di alamat ini. Periksa lagi tautannya, atau mulai dari Beranda.",
  },
  home: { id: "app.notFound.home", defaultMessage: "Ke Beranda" },
});

// Takes every address without a page of its own. Behind sign-in, so a stranger
// does not learn which addresses exist.
export const Route = createFileRoute("/_signed-in/$")({
  component: NotFoundPage,
});

function NotFoundPage() {
  const intl = useIntl();
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <StateCard
        illustration={emptySearch}
        title={intl.formatMessage(messages.title)}
        action={
          <ButtonLink to="/">
            <FormattedMessage {...messages.home} />
          </ButtonLink>
        }
      >
        <FormattedMessage {...messages.description} />
      </StateCard>
    </Page>
  );
}
