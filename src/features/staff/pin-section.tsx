import { defineMessage, useIntl } from "react-intl";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";
import { DetailsSection } from "./details-section.tsx";
import { PinBadge } from "./staff-badges.tsx";

const titleMessage = defineMessage({
  id: "staff.pin.title",
  defaultMessage: "PIN kasir",
});

export function PinSection({ profile }: { profile: Staff }) {
  const intl = useIntl();
  return (
    <DetailsSection title={intl.formatMessage(titleMessage)}>
      <div>
        <PinBadge profile={profile} />
      </div>
    </DetailsSection>
  );
}
