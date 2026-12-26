import { defineMessage } from "react-intl";

/** For a reason of a newer API, whose own word tells it from another new one. */
export const newReasonMessage = defineMessage<{ reason: string }>({
  id: "reports.newReason",
  defaultMessage: "Alasan baru ({reason})",
});
