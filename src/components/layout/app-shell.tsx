import type { MouseEvent, ReactNode } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import styles from "./app-shell.module.css";

const messages = defineMessages({
  skipToContent: {
    id: "app.shell.skipToContent",
    defaultMessage: "Langsung ke isi",
  },
});

type AppShellProps = {
  sidebar: ReactNode;
  /** Stands above every page, outside its main element. */
  banner: ReactNode;
  children: ReactNode;
};

/** The frame of the pages behind sign-in. It stays while they change. */
export function AppShell({ sidebar, banner, children }: AppShellProps) {
  return (
    <div className={styles.shell}>
      <a
        href="#content"
        className={`lumio-text-label ${styles.skipLink}`}
        onClick={skipToContent}
      >
        <FormattedMessage {...messages.skipToContent} />
      </a>
      {sidebar}
      <div className={styles.column}>
        <div className={styles.banner}>{banner}</div>
        {children}
      </div>
    </div>
  );
}

// The router would take the fragment for a navigation and add it to the
// history.
function skipToContent(event: MouseEvent) {
  event.preventDefault();
  document.getElementById("content")?.focus();
}
