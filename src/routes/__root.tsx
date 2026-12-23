import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Link,
  Outlet,
} from "@tanstack/react-router";
import { defineMessages, FormattedMessage } from "react-intl";
import styles from "./__root.module.css";

const messages = defineMessages({
  notFoundTitle: {
    id: "app.notFound.title",
    defaultMessage: "Halaman tidak ditemukan",
  },
  notFoundHome: {
    id: "app.notFound.home",
    defaultMessage: "Ke halaman utama",
  },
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
    // index.html has no title, because the browser would use it over this one.
    head: () => ({ meta: [{ title: "Lumio" }] }),
    component: RootLayout,
    notFoundComponent: NotFoundPage,
    errorComponent: ErrorPage,
  },
);

function RootLayout() {
  return (
    <>
      <HeadContent />
      <Outlet />
    </>
  );
}

function NotFoundPage() {
  return (
    <main className={styles.page}>
      <h1 className="lumio-text-headline">
        <FormattedMessage {...messages.notFoundTitle} />
      </h1>
      <Link to="/" className={`lumio-text-label ${styles.action}`}>
        <FormattedMessage {...messages.notFoundHome} />
      </Link>
    </main>
  );
}

// The error page replaces RootLayout, so it renders the document title itself.
function ErrorPage() {
  return (
    <main className={styles.page}>
      <HeadContent />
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
