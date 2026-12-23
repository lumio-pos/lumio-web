import type { Ref } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";
import { DetailsSection, DetailsText } from "./details-section.tsx";
import type { ProfileAction } from "./profile-actions.ts";

const messages = defineMessages({
  title: { id: "staff.status.title", defaultMessage: "Status" },
  active: {
    id: "staff.status.active",
    defaultMessage:
      "Staf nonaktif tidak bisa masuk ke kasir atau back office. Riwayat penjualannya tetap ada.",
  },
  own: {
    id: "staff.status.own",
    defaultMessage:
      "Kamu tidak bisa menonaktifkan profilmu sendiri. Minta pemilik lain kalau perlu.",
  },
});
const messagesWithName = defineMessages<
  Record<"inactive" | "inactiveWithoutPin", { name: string }>
>({
  inactive: {
    id: "staff.status.inactive",
    defaultMessage:
      "{name} bisa bekerja lagi dengan peran, outlet, dan PIN yang sama.",
  },
  inactiveWithoutPin: {
    id: "staff.status.inactiveWithoutPin",
    defaultMessage:
      "{name} bisa bekerja lagi dengan peran dan outlet yang sama.",
  },
});

type StatusSectionProps = {
  profile: Staff;
  /** What to call the person in a sentence. */
  name: string;
  /** Undefined for the own profile, which nobody can deactivate. */
  action: ProfileAction | undefined;
  titleRef: Ref<HTMLHeadingElement>;
};

export function StatusSection({
  profile: { isActive, isPinSet, lockState },
  name,
  action,
  titleRef,
}: StatusSectionProps) {
  const intl = useIntl();
  return (
    <DetailsSection
      title={intl.formatMessage(messages.title)}
      titleRef={titleRef}
      actions={
        action && (
          <Button
            variant={isActive ? "danger" : "primary"}
            size="small"
            unavailableReason={action.unavailableReason}
            onPress={action.onAction}
          >
            {action.label}
          </Button>
        )
      }
    >
      <DetailsText>
        {!action ? (
          <FormattedMessage {...messages.own} />
        ) : isActive ? (
          <FormattedMessage {...messages.active} />
        ) : (
          <FormattedMessage
            {...(isPinSet && lockState !== "hard"
              ? messagesWithName.inactive
              : messagesWithName.inactiveWithoutPin)}
            values={{ name }}
          />
        )}
      </DetailsText>
    </DetailsSection>
  );
}
