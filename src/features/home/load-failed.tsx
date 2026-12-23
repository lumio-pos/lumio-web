import { WarningCircleIcon } from "@phosphor-icons/react";
import { useId } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";

const messages = defineMessages({
  description: {
    id: "home.loadFailed.description",
    defaultMessage: "Bagian lain tetap bisa dipakai. Coba lagi sebentar lagi.",
  },
  retry: { id: "home.loadFailed.retry", defaultMessage: "Coba lagi" },
});

type LoadFailedProps = {
  title: string;
  isRetrying: boolean;
  onRetry: () => void;
};

/** Takes the place of the content of one card. The rest of the page stays. */
export function LoadFailed({ title, isRetrying, onRetry }: LoadFailedProps) {
  const titleId = useId();
  return (
    // Not an alert: several cards can fail together and would interrupt each
    // other.
    <div role="status">
      <EmptyState
        icon={WarningCircleIcon}
        title={title}
        titleId={titleId}
        description={<FormattedMessage {...messages.description} />}
        action={
          <Button
            variant="secondary"
            isPending={isRetrying}
            aria-describedby={titleId}
            onPress={onRetry}
          >
            <FormattedMessage {...messages.retry} />
          </Button>
        }
      />
    </div>
  );
}
