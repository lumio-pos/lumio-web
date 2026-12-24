import { defineMessages, FormattedMessage } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import styles from "./outlets-failed.module.css";

const messages = defineMessages({
  text: {
    id: "devices.outletsFailed.text",
    defaultMessage: "Nama outlet belum bisa dimuat.",
  },
  retry: { id: "devices.outletsFailed.retry", defaultMessage: "Coba lagi" },
});

type OutletsFailedProps = { isRetrying: boolean; onRetry: () => void };

/** Says that the names of the outlets are missing beside what did load. */
export function OutletsFailed({ isRetrying, onRetry }: OutletsFailedProps) {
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
