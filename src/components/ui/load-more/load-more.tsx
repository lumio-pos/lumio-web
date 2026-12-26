import { WarningCircleIcon } from "@phosphor-icons/react";
import { useEffect, useId, useRef } from "react";
import { VisuallyHidden } from "react-aria-components";
import { defineMessages, FormattedMessage } from "react-intl";
import { Button } from "../button/button.tsx";
import styles from "./load-more.module.css";

const messages = defineMessages({
  more: { id: "ui.loadMore.more", defaultMessage: "Muat lebih banyak" },
  retry: { id: "ui.loadMore.retry", defaultMessage: "Coba lagi" },
  failed: { id: "ui.loadMore.failed", defaultMessage: "Belum bisa dimuat." },
  end: { id: "ui.loadMore.end", defaultMessage: "Semua sudah tampil" },
});

type LoadMoreProps = {
  hasMore: boolean;
  /** The next rows are on their way. Not for the first ones. */
  isLoading: boolean;
  hasFailed: boolean;
  onLoadMore: () => void;
};

/** Stands under a list that the API gives part by part, without a total. */
export function LoadMore({
  hasMore,
  isLoading,
  hasFailed,
  onLoadMore,
}: LoadMoreProps) {
  const errorId = useId();
  const endRef = useRef<HTMLSpanElement>(null);
  const hadFocus = useRef(false);

  useEffect(() => {
    // The last rows took the button away, and the focus with it.
    if (!hasMore && hadFocus.current) {
      endRef.current?.focus({ preventScroll: true });
    }
  }, [hasMore]);

  if (!hasMore) {
    return (
      <VisuallyHidden>
        <span ref={endRef} tabIndex={-1}>
          <FormattedMessage {...messages.end} />
        </span>
      </VisuallyHidden>
    );
  }
  const isRefused = hasFailed && !isLoading;
  return (
    <div className={styles.loadMore}>
      <Button
        // React runs the cleanup while the button still stands in the page.
        ref={(button) => () => {
          hadFocus.current = document.activeElement === button;
        }}
        variant="secondary"
        isPending={isLoading}
        aria-describedby={isRefused ? errorId : undefined}
        onPress={onLoadMore}
      >
        <FormattedMessage {...(isRefused ? messages.retry : messages.more)} />
      </Button>
      {/* Under the button, which therefore stays where it was pressed. */}
      <div role="status">
        {isRefused && (
          <span id={errorId} className={`lumio-text-body-m ${styles.error}`}>
            <WarningCircleIcon aria-hidden className={styles.errorIcon} />
            <FormattedMessage {...messages.failed} />
          </span>
        )}
      </div>
    </div>
  );
}
