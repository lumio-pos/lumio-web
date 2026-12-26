import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link } from "@tanstack/react-router";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { DocumentTitle } from "../components/document-title.tsx";
import styles from "./__root.module.css";

const messages = defineMessages({
  documentTitle: { id: "app.documentTitle", defaultMessage: "Lumio" },
  notFoundTitle: {
    id: "app.notFound.title",
    defaultMessage: "Halaman tidak ditemukan",
  },
  notFoundHome: { id: "app.notFound.home", defaultMessage: "Ke Beranda" },
  errorTitle: {
    id: "app.error.title",
    defaultMessage: "Ada yang tidak beres",
  },
  errorDescription: {
    id: "app.error.description",
    defaultMessage:
      "Muat ulang halaman ini. Kalau masih terjadi, coba lagi nanti.",
  },
  errorReload: {
    id: "app.error.reload",
    defaultMessage: "Muat ulang halaman",
  },
});

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    // For an address that cannot be decoded, like /50%. No route matches it.
    notFoundComponent: NotFoundPage,
    errorComponent: ErrorPage,
  },
);

function NotFoundPage() {
  const intl = useIntl();
  return (
    <main className={styles.page}>
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <h1 className="lumio-text-headline">
        <FormattedMessage {...messages.notFoundTitle} />
      </h1>
      <Link to="/" className={`lumio-text-label ${styles.action}`}>
        <FormattedMessage {...messages.notFoundHome} />
      </Link>
    </main>
  );
}

function ErrorPage() {
  const intl = useIntl();
  return (
    <main className={styles.page}>
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <h1 className="lumio-text-headline">
        <FormattedMessage {...messages.errorTitle} />
      </h1>
      <p>
        <FormattedMessage {...messages.errorDescription} />
      </p>
      <button
        type="button"
        className={`lumio-text-label ${styles.action}`}
        onClick={() => window.location.reload()}
      >
        <FormattedMessage {...messages.errorReload} />
      </button>
    </main>
  );
}
