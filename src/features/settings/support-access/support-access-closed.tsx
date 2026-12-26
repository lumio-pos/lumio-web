import { defineMessage, useIntl } from "react-intl";
import { NoAccessPage } from "../../../components/layout/no-access-page.tsx";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import { settingsParts } from "../settings-parts.ts";

const lacksOutletsMessage = defineMessage({
  id: "settings.support.lacksOutlets",
  defaultMessage:
    "Akses tim Lumio berlaku di semua outlet, jadi hanya bisa dibuka oleh orang yang mengelola semua outlet.",
});

/** In place of the page, for somebody who may not answer Lumio support. */
export function SupportAccessClosed({ session }: { session: Session }) {
  const intl = useIntl();
  const { name, permissions } = settingsParts.support;
  const hasRight = permissions.every((each) =>
    session.permissions.includes(each),
  );
  return (
    <NoAccessPage
      name={name}
      reason={hasRight ? intl.formatMessage(lacksOutletsMessage) : undefined}
    />
  );
}
