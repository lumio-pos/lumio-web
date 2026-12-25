import { defineMessage, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { sharedReason } from "./catalogue-access.ts";

const changedElsewhereMessage = defineMessage({
  id: "products.import.changedElsewhere",
  defaultMessage: "Produk sedang diubah orang lain. Coba lagi.",
});

type ImportFailedProps = {
  error: Error | null;
  session: Session;
  /** What has stopped before its end. */
  title: string;
};

/** Why the API took no more rows of a file. */
export function ImportFailed({ error, session, title }: ImportFailedProps) {
  const intl = useIntl();
  const changedElsewhere = intl.formatMessage(changedElsewhereMessage);
  return (
    <SaveFailed
      error={error}
      session={session}
      title={title}
      messages={{
        "E-180002": sharedReason(intl, "products"),
        "E-210003": changedElsewhere,
        "E-210006": changedElsewhere,
      }}
    />
  );
}
