import { useState } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import statusError from "../../assets/status-error.svg";
import { ApiError } from "../../lib/api/request.ts";
import { Button } from "../ui/button/button.tsx";
import { StateCard } from "./state-card.tsx";

const messages = defineMessages({
  noAnswer: {
    id: "app.loadFailed.noAnswer",
    defaultMessage:
      "Data belum sampai ke sini. Cek koneksi internet kamu, lalu coba lagi.",
  },
  outage: {
    id: "app.loadFailed.outage",
    defaultMessage: "Data belum sampai ke sini. Coba lagi sebentar lagi.",
  },
  retry: { id: "app.loadFailed.retry", defaultMessage: "Coba lagi" },
});

type LoadFailedPageProps = {
  title: string;
  /** Of the query. Null while the query asks again. */
  error: Error | null;
  isRetrying: boolean;
  onRetry: () => void;
};

/** Takes the place of all that stands under the header of a page. */
export function LoadFailedPage({
  title,
  error,
  isRetrying,
  onRetry,
}: LoadFailedPageProps) {
  // The text must not change while the person waits for the next answer.
  const [lastError, setLastError] = useState(error);
  if (error && error !== lastError) setLastError(error);

  const hasNoAnswer =
    lastError instanceof ApiError && lastError.status === null;
  return (
    <div role="alert">
      <StateCard
        illustration={statusError}
        title={title}
        headingLevel={2}
        action={
          <Button isPending={isRetrying} onPress={onRetry}>
            <FormattedMessage {...messages.retry} />
          </Button>
        }
      >
        <FormattedMessage
          {...(hasNoAnswer ? messages.noAnswer : messages.outage)}
        />
      </StateCard>
    </div>
  );
}
