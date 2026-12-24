import type { ReactNode } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import { Button } from "../ui/button/button.tsx";
import styles from "./partly-failed.module.css";

const messages = defineMessages({
  text: {
    id: "app.partlyFailed.text",
    defaultMessage: "Sebagian belum bisa dimuat.",
  },
  retry: { id: "app.partlyFailed.retry", defaultMessage: "Coba lagi" },
});

type PartlyFailedProps = {
  isRetrying: boolean;
  onRetry: () => void;
  /** Says what is missing, where one text can. */
  children?: ReactNode;
};

/** Says that something is missing beside what did load. */
export function PartlyFailed({
  isRetrying,
  onRetry,
  children,
}: PartlyFailedProps) {
  return (
    <div role="status" className={styles.line}>
      <span className="lumio-text-body-m">
        {children ?? <FormattedMessage {...messages.text} />}
      </span>
      <Button
        variant="ghost"
        size="small"
        isPending={isRetrying}
        onPress={onRetry}
      >
        <FormattedMessage {...messages.retry} />
      </Button>
    </div>
  );
}
