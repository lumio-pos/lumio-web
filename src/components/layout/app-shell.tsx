import { type MouseEvent, type ReactNode, useState } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import { ToastProvider } from "../ui/toast/toast.tsx";
import styles from "./app-shell.module.css";
import { LeftListsContext } from "./use-list-link.ts";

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
  const [leftLists] = useState(() => new Map<string, object>());
  return (
    // Outside the pages, so that a toast outlives the page that shows it.
    <ToastProvider>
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
          <LeftListsContext value={leftLists}>{children}</LeftListsContext>
        </div>
      </div>
    </ToastProvider>
  );
}

// The router would take the fragment for a navigation and add it to the
// history.
function skipToContent(event: MouseEvent) {
  event.preventDefault();
  document.getElementById("content")?.focus();
}
