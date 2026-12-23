import { defineMessages, FormattedMessage } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import styles from "./partly-failed.module.css";

const messages = defineMessages({
  text: {
    id: "staff.partlyFailed.text",
    defaultMessage: "Sebagian belum bisa dimuat.",
  },
  retry: { id: "staff.partlyFailed.retry", defaultMessage: "Coba lagi" },
});

type PartlyFailedProps = { isRetrying: boolean; onRetry: () => void };

/** Says that something is missing beside the people who did load. */
export function PartlyFailed({ isRetrying, onRetry }: PartlyFailedProps) {
  return (
    <div role="status" className={styles.line}>
      <span className="lumio-text-body-m">
        <FormattedMessage {...messages.text} />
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
