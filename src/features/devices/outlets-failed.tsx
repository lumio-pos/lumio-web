import { defineMessage, FormattedMessage } from "react-intl";
import { PartlyFailed } from "../../components/layout/partly-failed.tsx";

const textMessage = defineMessage({
  id: "devices.outletsFailed.text",
  defaultMessage: "Nama outlet belum bisa dimuat.",
});

type OutletsFailedProps = { isRetrying: boolean; onRetry: () => void };

/** Says that the names of the outlets are missing beside what did load. */
export function OutletsFailed(props: OutletsFailedProps) {
  return (
    <PartlyFailed {...props}>
      <FormattedMessage {...textMessage} />
    </PartlyFailed>
  );
}
