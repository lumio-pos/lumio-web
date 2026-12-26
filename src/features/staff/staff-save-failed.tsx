import type { ComponentProps } from "react";
import { defineMessages, useIntl } from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";

const messages = defineMessages({
  moreRights: {
    id: "staff.saveFailed.moreRights",
    defaultMessage:
      "Peran ini punya izin yang tidak kamu punya. Minta pemilik usaha melakukannya.",
  },
  lastOwner: {
    id: "staff.saveFailed.lastOwner",
    defaultMessage:
      "Perlu ada Pemilik lain yang bisa masuk ke back office dan bekerja di semua outlet.",
  },
});

/** Why a profile did not change. */
export function StaffSaveFailed({
  messages: ownMessages,
  ...props
}: ComponentProps<typeof SaveFailed>) {
  const intl = useIntl();
  return (
    <SaveFailed
      {...props}
      messages={{
        "E-130005": intl.formatMessage(messages.moreRights),
        "E-130007": intl.formatMessage(messages.lastOwner),
        ...ownMessages,
      }}
    />
  );
}
