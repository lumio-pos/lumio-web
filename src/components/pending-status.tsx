import { VisuallyHidden } from "react-aria-components";
import { defineMessages, FormattedMessage } from "react-intl";

const messages = defineMessages({
  pending: { id: "app.pending", defaultMessage: "Memuat" },
});

/** Tells a screen reader that parts of the page still load. */
export function PendingStatus({ isPending }: { isPending: boolean }) {
  return (
    <VisuallyHidden role="status">
      {isPending && <FormattedMessage {...messages.pending} />}
    </VisuallyHidden>
  );
}
