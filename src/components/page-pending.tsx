import { CircleNotchIcon } from "@phosphor-icons/react";
import { defineMessages, useIntl } from "react-intl";
import { DocumentTitle } from "./document-title.tsx";
import styles from "./page-pending.module.css";

const messages = defineMessages({
  documentTitle: { id: "app.documentTitle", defaultMessage: "Lumio" },
  pending: { id: "app.pending", defaultMessage: "Memuat" },
});

/** Stands in for a page that takes long, because of its code or its data. */
export function PagePending() {
  const intl = useIntl();
  return (
    // The same id as on the pages of the shell, whose skip link leads to it.
    <main id="content" tabIndex={-1} className={styles.page}>
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <div role="status">
        <CircleNotchIcon
          role="img"
          aria-label={intl.formatMessage(messages.pending)}
          className={styles.spinner}
        />
      </div>
    </main>
  );
}
